const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../services/db');

const router = express.Router();

// ─── POST /api/learned ───────────────────────────────────────────────────────

router.post('/', async (req, res) => {
  try {
    const { userId } = req.user;
    const { conceptKey, label, short, long: longExplanation } = req.body;

    if (!conceptKey || !label) {
      return res.status(400).json({ error: 'conceptKey and label are required' });
    }

    // Check if user has already learned this concept
    const existingSnap = await db.collection('learned_concepts')
      .where('user_id', '==', userId)
      .where('concept_key', '==', conceptKey)
      .limit(1)
      .get();

    const alreadyKnew = !existingSnap.empty;

    if (!alreadyKnew) {
      const learnedId = uuidv4();
      await db.collection('learned_concepts').doc(learnedId).set({
        user_id: userId,
        concept_key: conceptKey,
        label,
        short_explanation: short || '',
        first_learned_at: Date.now(),
      });
    }

    // Ensure concept is in concept_cache
    const conceptCacheDoc = await db.collection('concept_cache').doc(conceptKey).get();
    if (!conceptCacheDoc.exists && (short || longExplanation)) {
      await db.collection('concept_cache').doc(conceptKey).set({
        concept_key: conceptKey,
        label,
        short_explanation: short || '',
        long_explanation: longExplanation || '',
        created_at: Date.now(),
      });
    }

    return res.json({ ok: true, alreadyKnew });
  } catch (err) {
    console.error('post learned error:', err);
    return res.status(500).json({ error: 'Failed to record learned concept' });
  }
});

// ─── GET /api/learned/today ──────────────────────────────────────────────────

router.get('/today', async (req, res) => {
  try {
    const { userId } = req.user;

    // Start of today in UTC
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    const cutoff = startOfDay.getTime();
    const snap = await db.collection('learned_concepts')
      .where('user_id', '==', userId)
      .get();

    const concepts = snap.docs
      .map(d => d.data())
      .filter(d => d.first_learned_at >= cutoff)
      .map(d => ({
        concept_key: d.concept_key,
        label: d.label,
        short_explanation: d.short_explanation,
        first_learned_at: d.first_learned_at,
      }))
      .sort((a, b) => a.first_learned_at - b.first_learned_at);

    return res.json(concepts);
  } catch (err) {
    console.error('get learned today error:', err);
    return res.status(500).json({ error: 'Failed to fetch learned concepts' });
  }
});

module.exports = router;
