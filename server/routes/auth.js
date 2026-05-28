const express = require('express');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { OAuth2Client } = require('google-auth-library');
const { db } = require('../services/db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// ─── Helper: find or create user by email ────────────────────────────────────

async function findOrCreateUser(email, googleId) {
  const usersRef = db.collection('users');
  const snapshot = await usersRef.where('email', '==', email).limit(1).get();

  if (!snapshot.empty) {
    const doc = snapshot.docs[0];
    // Backfill google_id if not yet stored
    if (googleId && !doc.data().google_id) {
      await doc.ref.update({ google_id: googleId });
    }
    return { id: doc.id, ...doc.data() };
  }

  const id = uuidv4();
  const userData = {
    email,
    google_id: googleId || null,
    created_at: Date.now(),
    location_city: null,
    location_state: null,
    location_country: null,
  };
  await usersRef.doc(id).set(userData);
  return { id, ...userData };
}

// ─── POST /api/auth/google ────────────────────────────────────────────────────

router.post('/google', async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential) return res.status(400).json({ error: 'credential is required' });

    // Verify the Google ID token
    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch (_) {
      return res.status(401).json({ error: 'Invalid Google credential' });
    }

    const email = payload.email?.toLowerCase();
    const googleId = payload.sub;

    if (!email) return res.status(400).json({ error: 'No email in Google account' });

    const user = await findOrCreateUser(email, googleId);

    const jwtPayload = { userId: user.id, email: user.email };
    const token = jwt.sign(jwtPayload, JWT_SECRET, { expiresIn: '30d' });

    const now = Date.now();
    await db.collection('sessions').doc(uuidv4()).set({
      user_id: user.id,
      expires_at: now + 30 * 24 * 60 * 60 * 1000,
    });

    const isNewUser = !user.location_city;
    return res.json({ jwt: token, isNewUser });
  } catch (err) {
    console.error('google auth error:', err);
    return res.status(500).json({ error: 'Authentication failed' });
  }
});

// ─── POST /api/auth/refresh ──────────────────────────────────────────────────

router.post('/refresh', async (req, res) => {
  try {
    const { jwt: oldToken } = req.body;
    if (!oldToken) return res.status(400).json({ error: 'JWT is required' });

    let decoded;
    try {
      decoded = jwt.verify(oldToken, JWT_SECRET, { ignoreExpiration: true });
    } catch (_) {
      return res.status(401).json({ error: 'Invalid token structure' });
    }

    const newToken = jwt.sign(
      { userId: decoded.userId, email: decoded.email },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    await db.collection('sessions').doc(uuidv4()).set({
      user_id: decoded.userId,
      expires_at: Date.now() + 30 * 24 * 60 * 60 * 1000,
    });

    return res.json({ jwt: newToken });
  } catch (err) {
    console.error('refresh error:', err);
    return res.status(500).json({ error: 'Failed to refresh token' });
  }
});

module.exports = router;
