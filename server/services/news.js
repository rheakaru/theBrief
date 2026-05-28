const axios = require('axios');

const GNEWS_API_KEY = process.env.GNEWS_API_KEY || '';
const NEWSAPI_KEY   = process.env.NEWSAPI_KEY || '';
const GNEWS_BASE    = 'https://gnews.io/api/v4/top-headlines';
const GNEWS_SEARCH  = 'https://gnews.io/api/v4/search';
const NEWSAPI_BASE  = 'https://newsapi.org/v2/everything';

const gnewsOk   = GNEWS_API_KEY   && GNEWS_API_KEY   !== 'your-gnews-api-key-here';
const newsapiOk = NEWSAPI_KEY     && NEWSAPI_KEY     !== 'your-newsapi-key-here';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** ISO 8601 timestamp for 24 hours ago */
function from24h() {
  return new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 19) + 'Z';
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been',
  'has', 'have', 'had', 'will', 'would', 'could', 'should', 'may', 'might',
  'its', 'his', 'her', 'their', 'after', 'as', 'into', 'over', 'says',
  'said', 'that', 'this', 'it', 'he', 'she', 'they', 'we', 'new', 'up',
]);

const SKIP_KEYWORDS = [
  'football', 'cricket', 'soccer', 'basketball', 'tennis', 'golf', 'baseball',
  'nfl', 'nba', 'mlb', 'nhl', 'ipl', 'world cup', 'olympics', 'championship',
  'tournament', 'match', 'player', 'coach', 'squad',
  'movie', 'film', 'celebrity', 'actor', 'actress', 'singer',
  'album', 'concert', 'award', 'oscar', 'grammy', 'box office',
  'streaming', 'netflix', 'disney', 'hollywood', 'bollywood', 'web series',
];

function titleWords(title) {
  return new Set(
    title.toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 3 && !STOP_WORDS.has(w))
  );
}

function isSkippable(article) {
  const text = `${article.title} ${article.description || ''}`.toLowerCase();
  return SKIP_KEYWORDS.some(kw => text.includes(kw));
}

/** Remove near-duplicate articles (3+ shared meaningful title words). */
function deduplicate(articles) {
  const selected = [];
  for (const article of articles) {
    const words = titleWords(article.title);
    const isDup = selected.some(s => {
      const shared = [...words].filter(w => s.words.has(w));
      return shared.length >= 3;
    });
    if (!isDup) selected.push({ article, words });
  }
  return selected.map(s => s.article);
}

/**
 * Normalise any article object into a common shape.
 * content may be truncated by the API — we keep whatever we get.
 */
function normalise(article, sourceLabel) {
  return {
    title:       article.title || '',
    description: article.description || '',
    content:     article.content || article.description || '',
    url:         article.url || '',
    publishedAt: article.publishedAt || '',
    source:      article.source?.name || sourceLabel || 'Unknown',
  };
}

// ─── Country code lookup ──────────────────────────────────────────────────────

const COUNTRY_CODES = {
  'australia': 'au', 'brazil': 'br', 'canada': 'ca', 'china': 'cn',
  'egypt': 'eg', 'france': 'fr', 'germany': 'de', 'greece': 'gr',
  'hong kong': 'hk', 'india': 'in', 'ireland': 'ie', 'israel': 'il',
  'italy': 'it', 'japan': 'jp', 'netherlands': 'nl', 'norway': 'no',
  'pakistan': 'pk', 'peru': 'pe', 'philippines': 'ph', 'portugal': 'pt',
  'romania': 'ro', 'russia': 'ru', 'singapore': 'sg', 'spain': 'es',
  'sweden': 'se', 'switzerland': 'ch', 'taiwan': 'tw', 'ukraine': 'ua',
  'united kingdom': 'gb', 'uk': 'gb', 'united states': 'us', 'usa': 'us',
  'new zealand': 'nz', 'south africa': 'za', 'mexico': 'mx', 'argentina': 'ar',
};

function toGNewsCode(country) {
  return COUNTRY_CODES[(country || '').toLowerCase().trim()] || null;
}

// ─── GNews ────────────────────────────────────────────────────────────────────

/**
 * Build GNews params per category.
 * Fixed categories use top-headlines (GNews editorial ranking + from filter).
 * Custom topics use the search endpoint with sortby=relevance.
 */
function gnewsParams(category, location = {}) {
  const from = from24h();
  const base = { apikey: GNEWS_API_KEY, lang: 'en', max: 10, from };
  const cc = toGNewsCode(location.country);

  switch (category) {
    case 'world':
      return { params: { ...base, topic: 'world' }, search: false };

    case 'national': {
      if (cc) return { params: { ...base, topic: 'nation', country: cc }, search: false };
      // No country code: fall back to a country-name search
      const q = location.country || 'national news';
      return { params: { ...base, q, sortby: 'relevance' }, search: true };
    }

    case 'state': {
      const q = location.state
        ? `"${location.state}"`
        : (location.country || 'local news');
      const p = { ...base, q, sortby: 'relevance' };
      if (cc) p.country = cc;
      return { params: p, search: true };
    }

    case 'local': {
      const q = location.city
        ? `"${location.city}"`
        : (location.state ? `"${location.state}"` : (location.country || 'local news'));
      const p = { ...base, q, sortby: 'relevance' };
      if (cc) p.country = cc;
      return { params: p, search: true };
    }

    default:
      return { params: { ...base, q: category, sortby: 'relevance' }, search: true };
  }
}

async function fetchGNews(category, location = {}) {
  if (!gnewsOk) return [];
  const { params, search } = gnewsParams(category, location);
  const endpoint = search ? GNEWS_SEARCH : GNEWS_BASE;
  try {
    const res = await axios.get(endpoint, { params, timeout: 10000 });
    return (res.data.articles || []).map(a => normalise(a, 'GNews'));
  } catch (err) {
    console.error('GNews fetch error:', err.message);
    return [];
  }
}

// ─── NewsAPI ──────────────────────────────────────────────────────────────────

/** Map category → NewsAPI `everything` query string */
function newsapiQuery(category, location = {}) {
  const country = location.country || '';
  switch (category) {
    case 'world':    return 'world OR international OR global';
    case 'national': return country || 'national news';
    case 'state':    return location.state
      ? `"${location.state}" ${country}`.trim()
      : (country || 'local news');
    case 'local':    return location.city
      ? `"${location.city}" ${location.state || country}`.trim()
      : (location.state || country || 'local news');
    default:         return category;
  }
}

async function fetchNewsAPI(category, location = {}) {
  if (!newsapiOk) return [];
  const params = {
    apiKey:   NEWSAPI_KEY,
    q:        newsapiQuery(category, location),
    language: 'en',
    sortBy:   'popularity',
    from:     from24h(),
    pageSize: 10,
  };
  try {
    const res = await axios.get(NEWSAPI_BASE, { params, timeout: 10000 });
    // NewsAPI marks removed articles with "[Removed]" title
    return (res.data.articles || [])
      .filter(a => a.title && a.title !== '[Removed]')
      .map(a => normalise(a, 'NewsAPI'));
  } catch (err) {
    console.error('NewsAPI fetch error:', err.message);
    return [];
  }
}

// ─── Combined fetch ───────────────────────────────────────────────────────────

/**
 * Fetch from both GNews and NewsAPI, combine, deduplicate, and filter.
 * Returns up to `max` articles for Claude to rank.
 * For custom topics, skip the entertainment/sports filter.
 */
async function fetchNews(category, location = {}) {
  const isCustom = !['world', 'national', 'state', 'local'].includes(category);

  const [gnews, newsapi] = await Promise.all([
    fetchGNews(category, location),
    fetchNewsAPI(category, location),
  ]);

  // Interleave: gnews[0], newsapi[0], gnews[1], newsapi[1], …
  const combined = [];
  const maxLen = Math.max(gnews.length, newsapi.length);
  for (let i = 0; i < maxLen; i++) {
    if (gnews[i])   combined.push(gnews[i]);
    if (newsapi[i]) combined.push(newsapi[i]);
  }

  const filtered  = isCustom ? combined : combined.filter(a => !isSkippable(a));
  const deduped   = deduplicate(filtered);

  // Return up to 15 for Claude to rank down to 5
  return deduped.slice(0, 15);
}

// ─── Search (for sources panel) ───────────────────────────────────────────────

async function searchNews(query, max = 5) {
  if (!gnewsOk) return [];
  const params = {
    apikey: GNEWS_API_KEY,
    q:      query,
    lang:   'en',
    max,
  };
  try {
    const res = await axios.get(GNEWS_SEARCH, { params, timeout: 10000 });
    return (res.data.articles || []).map(a => ({
      title:       a.title,
      url:         a.url,
      source:      a.source?.name || '',
      publishedAt: a.publishedAt || '',
    }));
  } catch (err) {
    console.error('searchNews error:', err.message);
    return [];
  }
}

/** Like searchNews but includes description — used for follow-story candidates. */
async function searchNewsDetailed(query, max = 8) {
  if (!gnewsOk) return [];
  const params = {
    apikey: GNEWS_API_KEY,
    q:      query,
    lang:   'en',
    max,
  };
  try {
    const res = await axios.get(GNEWS_SEARCH, { params, timeout: 10000 });
    return (res.data.articles || []).map(a => normalise(a, 'GNews'));
  } catch (err) {
    console.error('searchNewsDetailed error:', err.message);
    return [];
  }
}

module.exports = { fetchNews, searchNews, searchNewsDetailed };
