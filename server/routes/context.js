const express = require('express');
const { db } = require('../services/db');
const { explainConcept } = require('../services/claude');

const router = express.Router();

// ─── GET /api/context?key=slug&label=Term+Name ───────────────────────────────

router.get('/', async (req, res) => {
  try {
    const { key, label } = req.query;

    if (!key) {
      return res.status(400).json({ error: 'key query parameter is required' });
    }

    // Check concept_cache using key as doc ID
    const cacheDoc = await db.collection('concept_cache').doc(key).get();
    if (cacheDoc.exists) {
      const data = cacheDoc.data();
      return res.json({
        short: data.short_explanation,
        long: data.long_explanation,
        label: data.label,
        cached: true,
      });
    }

    // Not cached — generate with Claude
    const conceptLabel = label || key;
    let short;
    let long;

    try {
      ({ short, long } = await explainConcept(conceptLabel));
    } catch (claudeErr) {
      console.error('Claude explainConcept error:', claudeErr.message);
      return res.status(502).json({ error: 'Failed to generate concept explanation' });
    }

    // Save to concept_cache (never expires)
    await db.collection('concept_cache').doc(key).set({
      concept_key: key,
      label: conceptLabel,
      short_explanation: short,
      long_explanation: long,
      created_at: Date.now(),
    });

    return res.json({ short, long, label: conceptLabel, cached: false });
  } catch (err) {
    console.error('context error:', err);
    return res.status(500).json({ error: 'Failed to fetch concept explanation' });
  }
});

module.exports = router;
