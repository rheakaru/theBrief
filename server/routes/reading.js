const express = require('express');
const { db } = require('../services/db');

const router = express.Router();

// Collection: reading_log — one doc per entry, scoped by user_id + date

// GET /api/reading — all entries for the last N days (default 120)
router.get('/', async (req, res) => {
  try {
    const { userId } = req.user;
    const days = parseInt(req.query.days, 10) || 120;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    cutoff.setHours(0, 0, 0, 0);

    const snap = await db.collection('reading_log')
      .where('user_id', '==', userId)
      .where('created_at', '>=', cutoff.getTime())
      .orderBy('created_at', 'desc')
      .get();

    const entries = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return res.json(entries);
  } catch (err) {
    console.error('get reading error:', err);
    return res.status(500).json({ error: 'Failed to fetch reading log' });
  }
});

// POST /api/reading — log a reading entry for today
router.post('/', async (req, res) => {
  try {
    const { userId } = req.user;
    const { book, pages } = req.body;
    if (!book || !book.trim() || !pages || pages <= 0) {
      return res.status(400).json({ error: 'book and pages are required' });
    }

    const now = new Date();
    const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const docRef = await db.collection('reading_log').add({
      user_id: userId,
      book: book.trim(),
      pages: parseInt(pages, 10),
      date: dateKey,
      created_at: Date.now(),
    });

    return res.json({ id: docRef.id, book: book.trim(), pages: parseInt(pages, 10), date: dateKey });
  } catch (err) {
    console.error('add reading error:', err);
    return res.status(500).json({ error: 'Failed to log reading' });
  }
});

module.exports = router;
