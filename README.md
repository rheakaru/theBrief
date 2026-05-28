# The Brief

An anti-overwhelm news app. Opens as a near-blank screen — no images competing for attention, no headlines screaming. Go as shallow or as deep as you want, at your own pace.

## Tech Stack

- **Frontend:** React + Vite → Firebase Hosting
- **Backend:** Node.js + Express → Firebase Cloud Functions
- **Database:** Firestore
- **News:** GNews API
- **AI:** Anthropic Claude (`claude-sonnet-4-6`)
- **Auth:** 6-digit OTP via Resend email

---

## Prerequisites

- Node.js 18+
- Firebase CLI: `npm install -g firebase-tools`
- A Firebase project (create at [console.firebase.google.com](https://console.firebase.google.com))
  - Enable **Firestore** in the Firebase console
  - Enable **Firebase Hosting**
  - Enable **Firebase Functions** (requires Blaze/pay-as-you-go plan for external API calls)

---

## Setup

### 1. Clone and link Firebase project

```bash
cd TheBrief
firebase login
firebase use --add   # select your Firebase project
```

Update `.firebaserc` with your project ID.

### 2. Environment variables

Copy and fill in the env file for the server:

```bash
cp .env.example server/.env
```

Edit `server/.env`:
```
GNEWS_API_KEY=your_gnews_key        # https://gnews.io (free tier: 100 req/day)
ANTHROPIC_API_KEY=your_key          # https://console.anthropic.com
JWT_SECRET=your_64_char_random_hex  # node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
RESEND_API_KEY=your_key             # https://resend.com
EMAIL_FROM=hello@yourdomain.com
```

> **Dev tip:** If you leave keys as placeholders, the server returns mock data so you can build/test the UI without real API keys.

### 3. Install dependencies

```bash
# Server (Firebase Functions)
cd server && npm install && cd ..

# Client (React)
cd client && npm install && cd ..
```

### 4. Update Vite proxy

In `client/vite.config.js`, update the proxy target with your Firebase project ID:
```js
proxy: {
  '/api': 'http://localhost:5001/YOUR_PROJECT_ID/us-central1/api'
}
```

---

## Local Development

Run the Firebase emulator (functions) and Vite dev server in two terminals:

**Terminal 1 — Functions emulator:**
```bash
cd server
firebase emulators:start --only functions,firestore
```

**Terminal 2 — Frontend dev server:**
```bash
cd client
npm run dev
```

Open `http://localhost:5173`.

---

## Deploy

```bash
# Build the frontend
cd client && npm run build && cd ..

# Deploy everything (hosting + functions)
firebase deploy
```

Or deploy separately:
```bash
firebase deploy --only hosting
firebase deploy --only functions
```

### Setting environment variables for production

Use Firebase Functions config (or Secret Manager for sensitive keys):

```bash
# Option A: Firebase environment config (Functions v1)
firebase functions:config:set \
  app.gnews_api_key="YOUR_KEY" \
  app.anthropic_api_key="YOUR_KEY" \
  app.jwt_secret="YOUR_SECRET" \
  app.resend_api_key="YOUR_KEY" \
  app.email_from="hello@yourdomain.com"
```

Then in `server/index.js`, access via `functions.config().app.gnews_api_key` — or use a `.env` file deployed alongside the function (Firebase Functions supports `.env` files in the functions source directory since CLI v9).

**Simplest approach:** just add a `server/.env` file (it's in `.gitignore`) and Firebase Functions will load it automatically in production.

---

## Project Structure

```
TheBrief/
  firebase.json        ← Hosting + Functions config
  .firebaserc          ← Firebase project alias
  .env.example         ← Template for environment variables
  README.md
  client/              ← React + Vite frontend
    src/
      pages/           ← Landing, OtpVerify, Onboarding, Home
      components/      ← Masthead, TabBar, Story, Chip, etc.
      api.js           ← All API calls
      auth.js          ← JWT localStorage helpers
  server/              ← Firebase Cloud Functions (Express)
    routes/            ← auth, user, stories, context, notes, learned
    services/          ← db (Firestore), news (GNews), claude, email
    middleware/        ← JWT auth verification
    index.js           ← Entry point, exports `api` function
```

---

## Firestore Collections

| Collection | Purpose |
|---|---|
| `users` | User accounts (email, location) |
| `magic_tokens` | OTP tokens (6-digit, 10min expiry) |
| `sessions` | Active JWT sessions |
| `stories_cache` | Cached Claude-processed stories (1hr TTL) |
| `concept_cache` | Chip explanations (permanent) |
| `notes` | User notes + Q&A per story |
| `learned_concepts` | Concepts a user has opened |
| `user_interests` | Custom topic tabs (max 3) |
| `user_locations` | User location history |

---

## What's not built yet

- Push notifications
- Password auth / OAuth
- Social features
- Sports / entertainment stories
- React Native app
