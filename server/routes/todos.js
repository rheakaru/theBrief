const express = require('express');
const { db } = require('../services/db');

const router = express.Router();

// Collection: todos  — one doc per todo, scoped by user_id

// GET /api/todos — all active (not done) todos, ordered by position
router.get('/', async (req, res) => {
  try {
    const { userId } = req.user;
    const snap = await db.collection('todos')
      .where('user_id', '==', userId)
      .where('done', '==', false)
      .orderBy('position', 'asc')
      .get();

    const todos = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return res.json(todos);
  } catch (err) {
    console.error('get todos error:', err);
    return res.status(500).json({ error: 'Failed to fetch todos' });
  }
});

// POST /api/todos — add a new todo
router.post('/', async (req, res) => {
  try {
    const { userId } = req.user;
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'text is required' });
    }

    // Get max position
    const snap = await db.collection('todos')
      .where('user_id', '==', userId)
      .where('done', '==', false)
      .orderBy('position', 'desc')
      .limit(1)
      .get();

    const maxPos = snap.empty ? 0 : (snap.docs[0].data().position || 0);

    const docRef = await db.collection('todos').add({
      user_id: userId,
      text: text.trim(),
      done: false,
      position: maxPos + 1,
      created_at: Date.now(),
    });

    return res.json({ id: docRef.id, text: text.trim(), done: false, position: maxPos + 1 });
  } catch (err) {
    console.error('add todo error:', err);
    return res.status(500).json({ error: 'Failed to add todo' });
  }
});

// PUT /api/todos/:id/done — mark a todo as done
router.put('/:id/done', async (req, res) => {
  try {
    const { userId } = req.user;
    const docRef = db.collection('todos').doc(req.params.id);
    const doc = await docRef.get();
    if (!doc.exists || doc.data().user_id !== userId) {
      return res.status(404).json({ error: 'Todo not found' });
    }
    await docRef.update({ done: true, completed_at: Date.now() });
    return res.json({ ok: true });
  } catch (err) {
    console.error('complete todo error:', err);
    return res.status(500).json({ error: 'Failed to complete todo' });
  }
});

// PUT /api/todos/reorder — update positions for all active todos
router.put('/reorder', async (req, res) => {
  try {
    const { userId } = req.user;
    const { order } = req.body; // array of { id, position }
    if (!Array.isArray(order)) {
      return res.status(400).json({ error: 'order array is required' });
    }

    const batch = db.batch();
    for (const item of order) {
      const ref = db.collection('todos').doc(item.id);
      batch.update(ref, { position: item.position });
    }
    await batch.commit();
    return res.json({ ok: true });
  } catch (err) {
    console.error('reorder todos error:', err);
    return res.status(500).json({ error: 'Failed to reorder todos' });
  }
});

module.exports = router;
