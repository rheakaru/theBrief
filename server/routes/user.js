const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../services/db');

const router = express.Router();

// ─── GET /api/user/profile ───────────────────────────────────────────────────

router.get('/profile', async (req, res) => {
  try {
    const { userId } = req.user;

    const userDoc = await db.collection('users').doc(userId).get();
    if (!userDoc.exists) {
      return res.status(404).json({ error: 'User not found' });
    }
    const user = userDoc.data();

    const interestsSnap = await db.collection('user_interests')
      .where('user_id', '==', userId)
      .get();

    const interests = interestsSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => a.position - b.position);

    return res.json({
      email: user.email,
      city: user.location_city || null,
      state: user.location_state || null,
      country: user.location_country || null,
      interests,
    });
  } catch (err) {
    console.error('profile error:', err);
    return res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// ─── PUT /api/user/location ──────────────────────────────────────────────────

router.put('/location', async (req, res) => {
  try {
    const { userId } = req.user;
    const { city, state, country } = req.body;

    if (!city && !state && !country) {
      return res.status(400).json({ error: 'At least one location field is required' });
    }

    const now = Date.now();

    // Upsert user_locations
    const locSnap = await db.collection('user_locations')
      .where('user_id', '==', userId)
      .limit(1)
      .get();

    const locationData = {
      user_id: userId,
      city: city || null,
      state: state || null,
      country: country || null,
      updated_at: now,
    };

    if (locSnap.empty) {
      await db.collection('user_locations').doc(uuidv4()).set(locationData);
    } else {
      await locSnap.docs[0].ref.update(locationData);
    }

    // Also update the users doc
    await db.collection('users').doc(userId).update({
      location_city: city || null,
      location_state: state || null,
      location_country: country || null,
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error('location update error:', err);
    return res.status(500).json({ error: 'Failed to update location' });
  }
});

// ─── GET /api/user/interests ─────────────────────────────────────────────────

router.get('/interests', async (req, res) => {
  try {
    const { userId } = req.user;

    const snap = await db.collection('user_interests')
      .where('user_id', '==', userId)
      .get();

    const interests = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => a.position - b.position);
    return res.json(interests);
  } catch (err) {
    console.error('get interests error:', err);
    return res.status(500).json({ error: 'Failed to fetch interests' });
  }
});

// ─── POST /api/user/interests ────────────────────────────────────────────────

router.post('/interests', async (req, res) => {
  try {
    const { userId } = req.user;
    const { topic, display_label, position } = req.body;

    if (!topic || !display_label) {
      return res.status(400).json({ error: 'topic and display_label are required' });
    }

    const pos = Number(position);
    if (![0, 1, 2].includes(pos)) {
      return res.status(400).json({ error: 'position must be 0, 1, or 2' });
    }

    // Delete any existing interest at this position for this user
    const existingSnap = await db.collection('user_interests')
      .where('user_id', '==', userId)
      .where('position', '==', pos)
      .get();

    const deletePromises = existingSnap.docs.map((d) => d.ref.delete());
    await Promise.all(deletePromises);

    // Create new interest
    const id = uuidv4();
    await db.collection('user_interests').doc(id).set({
      user_id: userId,
      topic,
      display_label,
      position: pos,
      created_at: Date.now(),
    });

    return res.json({ ok: true });
  } catch (err) {
    console.error('post interest error:', err);
    return res.status(500).json({ error: 'Failed to save interest' });
  }
});

// ─── DELETE /api/user/interests/:position ────────────────────────────────────

router.delete('/interests/:position', async (req, res) => {
  try {
    const { userId } = req.user;
    const pos = Number(req.params.position);

    if (![0, 1, 2].includes(pos)) {
      return res.status(400).json({ error: 'position must be 0, 1, or 2' });
    }

    const snap = await db.collection('user_interests')
      .where('user_id', '==', userId)
      .where('position', '==', pos)
      .get();

    const deletePromises = snap.docs.map((d) => d.ref.delete());
    await Promise.all(deletePromises);

    return res.json({ ok: true });
  } catch (err) {
    console.error('delete interest error:', err);
    return res.status(500).json({ error: 'Failed to delete interest' });
  }
});

// ─── POST /api/user/checkins ─────────────────────────────────────────────────
// Add a check-in (free-text reflection / mood note)
router.post('/checkins', async (req, res) => {
  try {
    const { userId } = req.user;
    const { text } = req.body;
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'text is required' });
    }
    const id = uuidv4();
    const data = {
      user_id: userId,
      text: text.trim(),
      created_at: Date.now(),
    };
    await db.collection('user_checkins').doc(id).set(data);
    return res.json({ id, ...data });
  } catch (err) {
    console.error('post checkin error:', err);
    return res.status(500).json({ error: 'Failed to save check-in' });
  }
});

// ─── GET /api/user/checkins ──────────────────────────────────────────────────
// Returns all of the user's check-ins, newest first.
router.get('/checkins', async (req, res) => {
  try {
    const { userId } = req.user;
    const snap = await db.collection('user_checkins')
      .where('user_id', '==', userId)
      .get();
    const entries = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => b.created_at - a.created_at);
    return res.json({ entries });
  } catch (err) {
    console.error('get checkins error:', err);
    return res.status(500).json({ error: 'Failed to fetch check-ins' });
  }
});

// ─── POST /api/user/writing-ideas ────────────────────────────────────────────
router.post('/writing-ideas', async (req, res) => {
  try {
    const { userId } = req.user;
    const { text } = req.body;
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'text is required' });
    }
    const id = uuidv4();
    const data = {
      user_id: userId,
      text: text.trim(),
      created_at: Date.now(),
    };
    await db.collection('user_writing_ideas').doc(id).set(data);
    return res.json({ id, ...data });
  } catch (err) {
    console.error('post writing-idea error:', err);
    return res.status(500).json({ error: 'Failed to save writing idea' });
  }
});

// ─── GET /api/user/writing-ideas ─────────────────────────────────────────────
router.get('/writing-ideas', async (req, res) => {
  try {
    const { userId } = req.user;
    const snap = await db.collection('user_writing_ideas')
      .where('user_id', '==', userId)
      .get();
    const entries = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => b.created_at - a.created_at);
    return res.json({ entries });
  } catch (err) {
    console.error('get writing-ideas error:', err);
    return res.status(500).json({ error: 'Failed to fetch writing ideas' });
  }
});

// ─── DELETE /api/user/writing-ideas/:id ──────────────────────────────────────
router.delete('/writing-ideas/:id', async (req, res) => {
  try {
    const { userId } = req.user;
    const doc = await db.collection('user_writing_ideas').doc(req.params.id).get();
    if (!doc.exists || doc.data().user_id !== userId) {
      return res.status(404).json({ error: 'Not found' });
    }
    await doc.ref.delete();
    return res.json({ ok: true });
  } catch (err) {
    console.error('delete writing-idea error:', err);
    return res.status(500).json({ error: 'Failed to delete writing idea' });
  }
});

module.exports = router;
