require('dotenv').config();

const functions = require('firebase-functions');
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const storiesRoutes = require('./routes/stories');
const contextRoutes = require('./routes/context');
const notesRoutes = require('./routes/notes');
const learnedRoutes = require('./routes/learned');
const gmailRoutes = require('./routes/gmail');
const todosRoutes = require('./routes/todos');
const readingRoutes = require('./routes/reading');
const workoutRoutes = require('./routes/workout');
const authMiddleware = require('./middleware/auth');

const app = express();

app.use(cors({ origin: true }));
app.use(express.json());

// ─── Public routes ────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ ok: true }));

// ─── Public browsing routes (no auth required) ────────────────────────────────
app.use('/api/stories', storiesRoutes);
app.use('/api/context', contextRoutes);

// ─── Protected routes ─────────────────────────────────────────────────────────
app.use('/api/user', authMiddleware, userRoutes);
app.use('/api/notes', authMiddleware, notesRoutes);
app.use('/api/learned', authMiddleware, learnedRoutes);
app.use('/api/gmail', authMiddleware, gmailRoutes);
app.use('/api/todos', authMiddleware, todosRoutes);
app.use('/api/reading', authMiddleware, readingRoutes);
app.use('/api/workout', authMiddleware, workoutRoutes);

// ─── 404 catch-all ────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ─── Global error handler ─────────────────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Export as Firebase Cloud Function
exports.api = functions.https.onRequest(app);
