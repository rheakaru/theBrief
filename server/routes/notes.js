const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../services/db');
const { answerQuestion } = require('../services/claude');

const router = express.Router();

async function getTodayLearnedConcepts(userId) {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const cutoff = startOfDay.getTime();
  const snap = await db.collection('learned_concepts')
    .where('user_id', '==', userId)
    .get();
  return snap.docs
    .map(d => d.data())
    .filter(d => d.first_learned_at >= cutoff)
    .map(d => d.label);
}

async function getPriorQA(userId, storyKey) {
  const snap = await db.collection('notes')
    .where('user_id', '==', userId)
    .where('story_key', '==', storyKey)
    .where('type', '==', 'qa')
    .get();
  return snap.docs
    .map(d => d.data())
    .sort((a, b) => a.created_at - b.created_at)
    .map(d => ({ content: d.content, answer: d.answer }));
}

async function getStoryFromCache(storyKey) {
  // storyKey: "{cat}-{city|global}-{YYYY-MM-DD}-{hash}"
  // cache docId: "{prefix}-{cat}-{city|global}-{YYYY-MM-DD}"
  const parts = storyKey.split('-');
  const baseDocId = parts.slice(0, -1).join('-');
  // Try all known cache prefixes
  for (const docId of [`v4-${baseDocId}`, `v3-${baseDocId}`, `v2-${baseDocId}`, baseDocId]) {
    const cacheDoc = await db.collection('stories_cache').doc(docId).get();
    if (cacheDoc.exists) {
      const { stories } = cacheDoc.data();
      if (Array.isArray(stories)) {
        const found = stories.find(s => s.key === storyKey);
        if (found) return found;
      }
    }
  }
  return null;
}

// ─── POST /api/notes ─────────────────────────────────────────────────────────

router.post('/', async (req, res) => {
  try {
    const { userId } = req.user;
    const { storyKey, text, noteType } = req.body;

    if (!storyKey || !text) {
      return res.status(400).json({ error: 'storyKey and text are required' });
    }

    const question = text.trim();
    const type = noteType === 'why' ? 'why' : 'qa';

    const [conceptList, qaHistory, story] = await Promise.all([
      getTodayLearnedConcepts(userId),
      getPriorQA(userId, storyKey),
      getStoryFromCache(storyKey),
    ]);

    const lead = story ? story.lead : '';
    const para = story ? story.paragraph : '';

    let answer;
    try {
      answer = await answerQuestion(lead, para, conceptList, qaHistory, question);
    } catch (claudeErr) {
      console.error('answerQuestion error:', claudeErr.message);
      return res.status(502).json({ error: 'Failed to generate answer' });
    }

    if (answer.trim() === 'NOT_RELATED') {
      return res.json({ blocked: true, message: "That question doesn't seem to be about this story. Try asking something related to the article." });
    }

    // ephemeral=true means answer the question but don't persist (e.g. "why this matters")
    const ephemeral = req.query.ephemeral === 'true';

    if (!ephemeral) {
      const noteId = uuidv4();
      await db.collection('notes').doc(noteId).set({
        user_id: userId,
        story_key: storyKey,
        story_lead: story ? story.lead : '',
        type,
        content: question,
        answer,
        created_at: Date.now(),
      });
      return res.json({ id: noteId, type, content: question, answer, story_lead: story ? story.lead : '' });
    }

    return res.json({ type: 'qa', content: question, answer });
  } catch (err) {
    console.error('post note error:', err);
    return res.status(500).json({ error: 'Failed to save note' });
  }
});

// ─── GET /api/notes/:storyKey ─────────────────────────────────────────────────

router.get('/:storyKey', async (req, res) => {
  try {
    const { userId } = req.user;
    const { storyKey } = req.params;

    const snap = await db.collection('notes')
      .where('user_id', '==', userId)
      .where('story_key', '==', storyKey)
      .get();

    const notes = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => a.created_at - b.created_at);

    return res.json(notes);
  } catch (err) {
    console.error('get notes error:', err);
    return res.status(500).json({ error: 'Failed to fetch notes' });
  }
});

module.exports = router;
