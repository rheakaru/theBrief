const express = require('express');
const { db } = require('../services/db');

const router = express.Router();

const ALLOWED_EXERCISES = new Set([
  'skipping',
  'squats',
  'weighted squats',
  'arm lifts',
  'arm curls',
  'cross crunches',
]);

// GET /api/workout — all entries for the last N days (default 120)
router.get('/', async (req, res) => {
  try {
    const { userId } = req.user;
    const days = parseInt(req.query.days, 10) || 120;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    cutoff.setHours(0, 0, 0, 0);

    const snap = await db.collection('workout_log')
      .where('user_id', '==', userId)
      .where('created_at', '>=', cutoff.getTime())
      .orderBy('created_at', 'desc')
      .get();

    const entries = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return res.json(entries);
  } catch (err) {
    console.error('get workout error:', err);
    return res.status(500).json({ error: 'Failed to fetch workout log' });
  }
});

// POST /api/workout — log a workout entry for today
router.post('/', async (req, res) => {
  try {
    const { userId } = req.user;
    const { exercises } = req.body;
    if (!Array.isArray(exercises) || exercises.length === 0) {
      return res.status(400).json({ error: 'exercises array is required' });
    }

    const clean = [];
    for (const ex of exercises) {
      const name = (ex.name || '').trim().toLowerCase();
      const reps = parseInt(ex.reps, 10);
      if (!ALLOWED_EXERCISES.has(name) || !reps || reps <= 0) {
        return res.status(400).json({ error: `Invalid exercise: ${ex.name}` });
      }
      clean.push({ name, reps });
    }

    const now = new Date();
    const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const docRef = await db.collection('workout_log').add({
      user_id: userId,
      exercises: clean,
      date: dateKey,
      created_at: Date.now(),
    });

    return res.json({ id: docRef.id, exercises: clean, date: dateKey });
  } catch (err) {
    console.error('add workout error:', err);
    return res.status(500).json({ error: 'Failed to log workout' });
  }
});

module.exports = router;
