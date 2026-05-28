const express = require('express');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const { db } = require('../services/db');
const { fetchNews, searchNews, searchNewsDetailed } = require('../services/news');
const { rewriteLead, summariseStory, selectStories, generateFollowQuery, queryFromUserIntent } = require('../services/claude');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

function cacheDocId(cat, city) {
  return `v4-${cat}-${city || 'global'}-${todayString()}`;
}

// Detect leads that are Claude meta-responses rather than actual rewrites
const BAD_LEAD_PATTERNS = [
  /^i need more/i,
  /^i need the (full|complete|rest)/i,
  /^please provide/i,
  /^i (cannot|can't|don't|do not|don't have|am unable)/i,
  /^i'm unable/i,
  /please (provide|give me|share) the (full|complete|rest|original)/i,
  /\bprovide the full headline\b/i,
  /\bmore (of|context|information) (to|is needed)\b/i,
  /---\s*(let me|here|actually|correction)/i,
  /let me redo/i,
  /let me rewrite/i,
];
function isValidLead(lead) {
  if (!lead || lead.trim().length < 10) return false;
  return !BAD_LEAD_PATTERNS.some(re => re.test(lead.trim()));
}

// Extract 4-5 meaningful words from a lead to use as a search query
const STOP = new Set(['the','a','an','and','or','but','is','are','was','were','in','on','at','to','for','of','with','by','from','as','has','have','had','will','that','this','it','be','been','its','new','after','says','said','over','into','up','out','has','its']);
function extractQuery(lead) {
  return lead
    .replace(/[^a-zA-Z\s]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 3 && !STOP.has(w.toLowerCase()))
    .slice(0, 5)
    .join(' ');
}

// ─── GET /api/stories?cat=&location= ─────────────────────────────────────────

router.get('/', async (req, res) => {
  try {
    const { cat, location: locationParam } = req.query;
    if (!cat) return res.status(400).json({ error: 'cat query parameter is required' });

    let city = '', state = '', country = '';
    if (locationParam) {
      const parts = locationParam.split(',');
      city    = (parts[0] || '').trim();
      state   = (parts[1] || '').trim();
      country = (parts[2] || '').trim();
    }

    const docId = cacheDocId(cat, city);
    const now = Date.now();

    const cacheDoc = await db.collection('stories_cache').doc(docId).get();
    if (cacheDoc.exists) {
      const cached = cacheDoc.data();
      if (cached.fetched_at && now - cached.fetched_at < CACHE_TTL_MS) {
        return res.json({ stories: cached.stories, cached: true });
      }
    }

    let articles;
    try {
      articles = await fetchNews(cat, { city, state, country });
    } catch (fetchErr) {
      console.error('GNews fetch error:', fetchErr.message);
      return res.status(502).json({ error: 'Failed to fetch news articles' });
    }

    if (!articles || articles.length === 0) return res.json({ stories: [] });

    // Let Claude pick the 5 most important from the combined pool
    const selectedIndices = await selectStories(articles, 5);
    const selected = selectedIndices.map(i => articles[i]);

    const storyBaseKey = `${cat}-${city || 'global'}-${todayString()}`;

    const processingResults = await Promise.allSettled(
      selected.map(async (article) => {
        // Key is content-specific: same article always gets the same key,
        // different article at the same position gets a different key.
        // This prevents old Q&A notes from bleeding into new stories.
        const articleSlug = crypto
          .createHash('md5')
          .update(article.url || article.title || Math.random().toString())
          .digest('hex')
          .slice(0, 8);
        let lead, paragraph, chips = [];
        try {
          [lead, { paragraph, chips }] = await Promise.all([
            rewriteLead(article.title),
            summariseStory(article.title, article.description || '', article.content || ''),
          ]);
        } catch (claudeErr) {
          console.error(`Claude failed for article ${index}:`, claudeErr.message);
          lead = article.title;
          paragraph = article.description || '';
          chips = [];
        }
        return {
          key: `${storyBaseKey}-${articleSlug}`,
          lead, paragraph, chips,
          source: article.source || 'Unknown',
          url: article.url || '',
        };
      })
    );

    const stories = processingResults
      .filter(r => r.status === 'fulfilled')
      .map(r => r.value)
      .filter(s => isValidLead(s.lead));

    try {
      await db.collection('stories_cache').doc(docId).set({ category: cat, stories, fetched_at: now });
    } catch (cacheErr) {
      console.error('Failed to write stories cache:', cacheErr.message);
    }

    return res.json({ stories });
  } catch (err) {
    console.error('stories error:', err);
    return res.status(500).json({ error: 'Failed to load stories' });
  }
});

// ─── GET /api/stories/sources?q= ─────────────────────────────────────────────

router.get('/sources', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.status(400).json({ error: 'q is required' });
    const query = extractQuery(q);
    const articles = await searchNews(query || q, 5);
    return res.json({ articles });
  } catch (err) {
    console.error('sources error:', err);
    return res.status(500).json({ error: 'Failed to fetch sources' });
  }
});

// ─── POST /api/stories/follow ─────────────────────────────────────────────────

router.post('/follow', authMiddleware, async (req, res) => {
  try {
    const { userId } = req.user;
    const { storyKey, lead, paragraph } = req.body;
    if (!storyKey || !lead) return res.status(400).json({ error: 'storyKey and lead are required' });

    // Idempotent: don't follow same story twice
    const existing = await db.collection('followed_stories')
      .where('user_id', '==', userId)
      .where('story_key', '==', storyKey)
      .limit(1).get();

    if (!existing.empty) {
      return res.json({ id: existing.docs[0].id, already: true });
    }

    const id = uuidv4();
    await db.collection('followed_stories').doc(id).set({
      user_id: userId,
      story_key: storyKey,
      lead,
      paragraph: paragraph || '',
      search_query: extractQuery(lead),
      followed_at: Date.now(),
    });

    return res.json({ id });
  } catch (err) {
    console.error('follow error:', err);
    return res.status(500).json({ error: 'Failed to follow story' });
  }
});

// ─── DELETE /api/stories/follow/:id ──────────────────────────────────────────

router.delete('/follow/:id', authMiddleware, async (req, res) => {
  try {
    const { userId } = req.user;
    const { id } = req.params;
    const doc = await db.collection('followed_stories').doc(id).get();
    if (!doc.exists || doc.data().user_id !== userId) {
      return res.status(404).json({ error: 'Not found' });
    }
    await doc.ref.delete();
    return res.json({ ok: true });
  } catch (err) {
    console.error('unfollow error:', err);
    return res.status(500).json({ error: 'Failed to unfollow story' });
  }
});

// ─── GET /api/stories/following/:followId/updates ────────────────────────────

router.get('/following/:followId/updates', authMiddleware, async (req, res) => {
  try {
    const { userId } = req.user;
    const { followId } = req.params;

    const doc = await db.collection('followed_stories').doc(followId).get();
    if (!doc.exists || doc.data().user_id !== userId) {
      return res.status(404).json({ error: 'Not found' });
    }

    const data = doc.data();
    let smartQuery = data.smart_query;

    // Generate and cache the Claude-powered query if not yet stored
    if (!smartQuery) {
      smartQuery = await generateFollowQuery(data.lead, data.paragraph || '');
      await doc.ref.update({ smart_query: smartQuery });
    }

    // Search both GNews and NewsAPI with the smart query
    const [gnewsResults, newsapiResults] = await Promise.all([
      searchNews(smartQuery, 8),
      (async () => {
        const { NEWSAPI_KEY } = process.env;
        if (!NEWSAPI_KEY || NEWSAPI_KEY === 'your-newsapi-key-here') return [];
        try {
          const axios = require('axios');
          const res2 = await axios.get('https://newsapi.org/v2/everything', {
            params: {
              apiKey: NEWSAPI_KEY,
              q: smartQuery,
              language: 'en',
              sortBy: 'publishedAt',
              from: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
              pageSize: 8,
            },
            timeout: 10000,
          });
          return (res2.data.articles || [])
            .filter(a => a.title && a.title !== '[Removed]')
            .map(a => ({ title: a.title, url: a.url, source: a.source?.name || '', publishedAt: a.publishedAt }));
        } catch (_) { return []; }
      })(),
    ]);

    // Merge, deduplicate by URL, sort by date
    const seen = new Set();
    const merged = [...gnewsResults, ...newsapiResults]
      .filter(a => { if (seen.has(a.url)) return false; seen.add(a.url); return true; })
      .sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0))
      .slice(0, 10);

    return res.json({ articles: merged, query: smartQuery });
  } catch (err) {
    console.error('following updates error:', err);
    return res.status(500).json({ error: 'Failed to fetch updates' });
  }
});

// ─── GET /api/stories/following ───────────────────────────────────────────────

router.get('/following', authMiddleware, async (req, res) => {
  try {
    const { userId } = req.user;
    const snap = await db.collection('followed_stories')
      .where('user_id', '==', userId)
      .get();

    const followed = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => b.followed_at - a.followed_at);

    return res.json({ followed });
  } catch (err) {
    console.error('following error:', err);
    return res.status(500).json({ error: 'Failed to fetch followed stories' });
  }
});

// ─── POST /api/stories/search-follow ─────────────────────────────────────────
// User types a story description; returns candidate articles to pick from.

router.post('/search-follow', authMiddleware, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ error: 'text is required' });

    const searchQuery = await queryFromUserIntent(text.trim());
    const articles = await searchNewsDetailed(searchQuery, 8);

    // Deduplicate by URL and take top 5
    const seen = new Set();
    const candidates = articles
      .filter(a => { if (!a.url || seen.has(a.url)) return false; seen.add(a.url); return true; })
      .slice(0, 5);

    return res.json({ articles: candidates, searchQuery });
  } catch (err) {
    console.error('search-follow error:', err);
    return res.status(500).json({ error: 'Failed to search stories' });
  }
});

module.exports = router;
