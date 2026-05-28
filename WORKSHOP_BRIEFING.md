# The Brief Inbox — Workshop Briefing Document

> **Purpose**: This document is a complete technical reference for another AI assistant (or human curriculum designer) to build a slide deck for a live, step-by-step rebuild workshop with 10 beginners.

---

## 1. Project overview

The Brief is a personal news-reading PWA that summarises daily stories using Claude AI. The Brief Inbox is a private add-on at the `/inbox` route that connects to the user's Gmail account via OAuth 2.0, fetches their inbox, and sorts every email into one of 13 visual "bucket" cards (like Hoovu, Banking, Calendar, Real Convos, etc.) displayed in a tactile, stacked-paper grid. Users can click into any bucket to see flashcards for each email, star/trash/reply/block directly from the UI, and use an AI-powered "Emails you should send" feature that drafts outreach suggestions based on the user's reading history and a free-text "about me" context they paste from Claude.ai.

### Core user-facing features (in encounter order)

- **Google Sign-In** — one-tap OAuth login, JWT stored in localStorage
- **Gmail Connect** — separate OAuth consent granting Gmail read/modify/send/compose/filter scopes
- **Landing grid** — 13 bucket cards in a 6-column grid with stacked-paper depth proportional to email count, plus a featured "Emails you should send" banner above
- **Bucket view** — flashcard grid for one bucket with sub-bucket filter chips (e.g., Calendar → Google Calendar / Luma / Fireflies.ai / Event Invites)
- **Flashcard actions** — click to expand, hover for Star / Trash / Reply / Block-Unsubscribe buttons
- **Email modal** — full thread view with immediate header render and background thread fetch, plus inline reply composer
- **Mark all as read** — batch operation per bucket (or per sub-bucket filter)
- **Block / Unsubscribe** — creates a Gmail filter to auto-trash future emails from sender, or sends a mailto unsubscribe
- **"Emails you should send"** — AI feature (see below)

### The "Emails you should send" feature — end to end

1. User clicks the green banner on the landing grid → navigates to `SuggestEmails.jsx`
2. At the top: a collapsible "Your context" panel. User pastes their Claude.ai personalization text (from claude.ai → Settings → Personalization). This auto-saves to Firestore collection `user_about_me/{userId}` after 1 second of no typing.
3. User clicks "Generate suggestions"
4. Client calls `POST /api/gmail/suggest-emails` (authenticated via JWT)
5. Server gathers:
   - The saved about-me text from Firestore
   - User profile (location, city, state)
   - User interests from `user_interests` collection
   - Last 30 learned concepts from `learned_concepts` collection
   - Last 20 followed stories from `story_follow` collection
   - Last 20 story notes from `story_notes` collection
6. Server calls Claude Sonnet 4.6 (`claude-sonnet-4-6`) with a structured prompt asking for JSON with `insights` (3-5 bullet points starting with "You...") and `suggestions` (3 emails with recipient, context, subject, body)
7. Response is parsed and rendered: insights in a green callout box, each suggestion as an editable card with "Edit & send" button
8. Clicking "Edit & send" opens inline editing of subject + body → "Send" fires `POST /api/gmail/send` which constructs an RFC 2822 message and sends via Gmail API
9. "Regenerate suggestions" button at the bottom re-runs the whole flow

---

## 2. Tech stack

### Frontend
| Package | Version | Purpose |
|---------|---------|---------|
| react | ^18.2.0 | UI framework |
| react-dom | ^18.2.0 | DOM rendering |
| framer-motion | ^12.38.0 | Flashcard animations, layout transitions, collapse animation |
| firebase | ^12.11.0 | Client-side Firebase SDK (imported but auth is JWT-based, not Firebase Auth client) |
| vite | ^5.1.4 | Build tool + dev server |
| vite-plugin-pwa | ^1.2.0 | PWA service worker generation |
| sharp | ^0.34.5 | Image processing (icon generation, dev dependency) |

**Styling**: Vanilla CSS in a single `App.css` file (~2,400 lines) using CSS custom properties (`--bg`, `--ink`, `--green`, `--font-body`, `--font-ui`). No Tailwind, no CSS-in-JS, no preprocessor.

**Fonts**: Google Fonts — Lora (serif, body/headlines) and DM Mono (monospace, UI/labels/buttons).

**Routing**: No router library. `window.location.pathname.startsWith('/inbox')` in `App.jsx` conditionally renders `<InboxApp />`.

### Backend
| Package | Version | Purpose |
|---------|---------|---------|
| express | ^4.18.3 | HTTP server |
| firebase-admin | ^12.0.0 | Firestore access from Cloud Functions |
| firebase-functions | ^4.7.0 | Cloud Functions runtime |
| googleapis | ^171.4.0 | Gmail API client |
| google-auth-library | ^9.0.0 | Google OAuth2 token verification |
| jsonwebtoken | ^9.0.2 | JWT sign/verify for auth |
| @anthropic-ai/sdk | ^0.24.3 | Claude API calls |
| cors | ^2.8.5 | CORS middleware |
| resend | ^3.2.0 | Transactional email (OTP codes) |
| axios | ^1.6.8 | HTTP client for news APIs |
| uuid | ^9.0.1 | UUID generation for document IDs |
| dotenv | ^16.4.5 | Environment variable loading |

### Firebase services actually wired up
- **Firebase Hosting** — serves `client/dist/` static files, SPA rewrite for all non-API routes
- **Cloud Functions (1st gen, Node.js 22)** — single exported function `api` that is the Express app
- **Firestore** — all persistent data (users, sessions, stories cache, user activity, Gmail tokens, about-me text)
- **NOT used**: Firebase Auth (custom JWT instead), Firebase Storage, Firebase Realtime Database, Firebase Extensions

### AI/LLM calls
- **Model**: `claude-sonnet-4-6` (defined in `server/services/claude.js` line 4)
- **Called from**: Server-side only (Cloud Functions), never from the frontend
- **Functions that call Claude**:
  - `rewriteLead(headline)` — rewrites news headlines
  - `summariseStory(title, description, content)` — generates story summaries with embedded concept chips
  - `selectStories(articles, n)` — picks top N stories from a pool
  - `answerQuestion(lead, para, conceptList, qaHistory, question)` — answers user questions about stories
  - `explainConcept(label)` — explains a concept chip
  - `generateFollowQuery(lead, paragraph)` — generates search queries for story following
  - `queryFromUserIntent(userText)` — converts user text to search query
  - `suggestEmails(userData)` — generates email outreach suggestions (the inbox feature)

### Third-party APIs
- **Gmail API** via `googleapis` npm package
  - OAuth scopes: `gmail.readonly`, `gmail.modify`, `gmail.send`, `gmail.compose`, `gmail.settings.basic`
  - Auth flow: server-side OAuth2 with redirect (see Section 5)
- **GNews API** — news article fetching
- **Resend** — transactional email for OTP login codes

---

## 3. File & folder structure

```
TheBrief/
├── .env.example                      # Root env example (news API keys, Anthropic, JWT)
├── .firebaserc                       # Firebase project alias (the-b-590d2)
├── firebase.json                     # Hosting + Functions + Firestore config
├── firestore.indexes.json            # Firestore composite indexes
├── firestore.rules                   # Security rules (deny all direct client access)
├── README.md
├── WORKSHOP_BRIEFING.md              # This document
│
├── client/                           # ── FRONTEND (React + Vite SPA) ──
│   ├── .env                          # VITE_GOOGLE_CLIENT_ID for Google Sign-In
│   ├── index.html                    # Entry HTML with Google Fonts preconnect
│   ├── package.json
│   ├── vite.config.js                # Vite config: React plugin, PWA plugin, API proxy
│   │
│   ├── public/                       # Static assets served as-is
│   │   ├── icon.svg                  # Brief favicon (lowercase "b" on cream)
│   │   ├── icon-192.png / icon-512.png
│   │   ├── apple-touch-icon.png      # iOS homescreen icon (180px)
│   │   ├── icon-inbox.svg            # Inbox favicon ("the brief" + "inbox" on cream)
│   │   └── icon-inbox-180/192/512.png
│   │
│   └── src/
│       ├── App.jsx                   # Root: auth check, /inbox routing, LoginPrompt
│       ├── App.css                   # ALL styles (~2,400 lines, CSS variables)
│       ├── main.jsx                  # React entry point
│       ├── auth.js                   # localStorage JWT helpers (getToken/setToken/clearToken)
│       ├── api.js                    # fetch wrapper for /api/* with Bearer auth
│       ├── analytics.js              # Event tracking
│       │
│       ├── components/               # Shared UI for The Brief (news app)
│       │   ├── Masthead.jsx          # "the brief" header with date + location
│       │   ├── TabBar.jsx            # Category tabs (World, India, State, etc.)
│       │   ├── StoryList.jsx         # Renders list of stories
│       │   ├── Story.jsx             # Single story with chips, Q&A, following
│       │   ├── Chip.jsx              # Interactive concept chip with popover
│       │   ├── LoginPrompt.jsx       # Google Sign-In modal
│       │   ├── LocationPicker.jsx    # City/state picker
│       │   ├── FollowingPanel.jsx    # Side panel for followed stories
│       │   ├── FollowingList.jsx     # List inside following panel
│       │   ├── InterestsPanel.jsx    # Custom topic interests
│       │   ├── LearnedPanel.jsx      # Today's learned concepts
│       │   ├── MarginNote.jsx        # Margin annotation on stories
│       │   ├── BriefedModal.jsx      # "You're briefed!" completion modal
│       │   ├── Toast.jsx             # Toast notification
│       │   ├── TourPrompt.jsx        # Onboarding tour offer
│       │   └── TourTooltip.jsx       # Tour step tooltip
│       │
│       └── pages/
│           ├── Home.jsx              # Main news page with tab switching + story cache
│           ├── Landing.jsx           # Landing page
│           ├── Onboarding.jsx        # New user onboarding flow
│           ├── OtpVerify.jsx         # OTP verification
│           │
│           └── inbox/                # ── THE INBOX FEATURE ──
│               ├── InboxApp.jsx      # Root: Gmail status, email fetch, state, view routing
│               ├── InboxGrid.jsx     # Masthead + 6-col grid of BucketCards
│               ├── BucketCard.jsx    # Stacked-paper card with depth effect
│               ├── BucketView.jsx    # Flashcard grid + sub-bucket filter chips
│               ├── FlashCard.jsx     # Email card with hover actions
│               ├── EmailModal.jsx    # Full thread view + reply composer
│               ├── GmailConnect.jsx  # "Connect Gmail" OAuth button
│               ├── SuggestEmails.jsx # "Emails you should send" view with about-me editor
│               ├── classify.js       # Email classification logic (13 buckets, sub-buckets)
│               └── inboxApi.js       # fetch wrapper for /api/gmail/* endpoints
│
└── server/                           # ── BACKEND (Express on Firebase Cloud Functions) ──
    ├── .env                          # All secrets (API keys, JWT secret, Gmail OAuth creds)
    ├── .env.example                  # Template with placeholder values
    ├── package.json
    ├── index.js                      # Express app setup, route mounting, Firebase export
    │
    ├── middleware/
    │   └── auth.js                   # JWT validation middleware (sets req.user)
    │
    ├── routes/
    │   ├── auth.js                   # POST /google (Google Sign-In), POST /refresh
    │   ├── user.js                   # GET/PUT profile, location, interests
    │   ├── stories.js                # GET stories, follow/unfollow, sources, search
    │   ├── context.js                # GET concept context/explanations
    │   ├── notes.js                  # POST/GET story notes
    │   ├── learned.js                # POST/GET learned concepts
    │   └── gmail.js                  # All inbox endpoints (18 routes — see Section 5)
    │
    └── services/
        ├── db.js                     # Firebase Admin SDK init + Firestore export
        ├── claude.js                 # All Claude API calls (8 functions)
        ├── gmail.js                  # OAuth2 client management, token storage/refresh
        ├── news.js                   # GNews/NewsAPI fetching + caching
        └── email.js                  # Resend transactional email (OTP)
```

---

## 4. Firebase configuration

### Firestore collections and document shapes

| Collection | Doc ID | Fields |
|-----------|--------|--------|
| `users` | UUID | `email: string`, `google_id: string`, `location_city: string?`, `location_state: string?`, `location_country: string?`, `created_at: number` |
| `sessions` | UUID | `user_id: string`, `expires_at: number` |
| `user_interests` | auto | `user_id: string`, `topic: string`, `display_label: string`, `position: number` |
| `user_locations` | auto | `user_id: string`, `city: string`, `state: string`, `country: string` |
| `stories_cache` | composite key | `stories: array`, `fetched_at: number`, `category: string`, `location: string` |
| `story_follow` | auto | `user_id: string`, `story_key: string`, `lead: string`, `paragraph: string`, `followed_at: number` |
| `story_notes` | auto | `user_id: string`, `story_key: string`, `text: string`, `note_type: string`, `created_at: number` |
| `learned_concepts` | auto | `user_id: string`, `concept_key: string`, `label: string`, `short: string`, `long: string`, `learned_at: number` |
| `gmail_tokens` | userId | `access_token: string`, `refresh_token: string`, `expiry_date: number`, `scope: string`, `updated_at: number` |
| `user_about_me` | userId | `text: string`, `updated_at: number` |

### Auth providers
- **Google OAuth (server-verified)**: Google Sign-In on the client sends a credential to `POST /api/auth/google`. Server verifies via `google-auth-library`, creates a user document in Firestore, and returns a 30-day JWT. No Firebase Auth client SDK is used for auth state — it's entirely custom JWT.
- **Gmail OAuth (separate flow)**: A second OAuth consent for Gmail API access, using a different OAuth client ID with `client_secret` (web application type). Tokens stored in `gmail_tokens` collection.

### Cloud Functions
| Name | Trigger | Description |
|------|---------|-------------|
| `api` | HTTP (onRequest) | The entire Express app. Handles all `/api/*` routes. Deployed to `us-central1`. |

There is only one Cloud Function. There are **no scheduled functions** in this project. There are **no Firestore-triggered functions**.

### Security rules
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```
**All direct client access is denied.** Every read/write goes through the Express Cloud Function using the Firebase Admin SDK, which bypasses security rules. This is a deliberate architecture choice — the JWT auth middleware on the Express side is the access control layer, not Firestore rules.

**Beginner note**: This means you cannot use the Firestore console's "Rules playground" to test access. All data operations happen server-side.

---

## 5. The Gmail integration

### Exact OAuth scopes requested
```
https://www.googleapis.com/auth/gmail.readonly
https://www.googleapis.com/auth/gmail.modify
https://www.googleapis.com/auth/gmail.send
https://www.googleapis.com/auth/gmail.compose
https://www.googleapis.com/auth/gmail.settings.basic
```

Defined in `server/services/gmail.js` lines 5-11. The `gmail.settings.basic` scope is required for creating filters (the Block Sender feature).

### Auth flow (redirect-based, server-side)
1. Client calls `GET /api/gmail/auth-url` → server generates a Google OAuth URL using `googleapis` OAuth2Client with the scopes above and returns it as JSON
2. Client does `window.location.href = url` → user is redirected to Google's consent screen
3. After consent, Google redirects back to `GMAIL_REDIRECT_URI` (set to `https://the-b-590d2.web.app/inbox`) with `?code=...` in the URL
4. `InboxApp.jsx` detects the `code` query param on mount, calls `GET /api/gmail/callback?code=...`
5. Server exchanges the code for tokens via `oauth2Client.getToken(code)`, stores them in Firestore `gmail_tokens/{userId}`
6. Client cleans the URL with `window.history.replaceState` and proceeds to load emails

### How emails are fetched
- **On every page load** of `/inbox` (no caching, no incremental sync):
  1. `GET /api/gmail/emails` — calls `gmail.users.messages.list` with `labelIds: ['INBOX']`, `maxResults: 200`
  2. For each message ID, calls `gmail.users.messages.get` with `format: 'metadata'` and specific `metadataHeaders`: From, To, Cc, Subject, Date, List-Unsubscribe, X-Mailer, Reply-To
  3. Returns an array of email objects with parsed sender, snippet, labels, timestamps
  4. Simultaneously, `GET /api/gmail/sent` fetches up to 500 sent messages (paginated), extracts all recipient `To`/`Cc` addresses → returns as a deduplicated array of emails for the "Real Convos" classification
- **Thread fetch** (on-demand): When user clicks a flashcard, `GET /api/gmail/thread/:id` fetches the full thread with `format: 'full'`, decodes base64url bodies, returns HTML and plain-text versions of each message

### How emails are stored
**They are NOT stored in Firestore.** Emails are streamed directly from the Gmail API on each page load. The client receives the full list, classifies them in-browser, and renders. Nothing is persisted. If the user refreshes, all 200+ emails are re-fetched from Gmail.

The only Gmail-related data persisted in Firestore:
- `gmail_tokens/{userId}` — OAuth access/refresh tokens (for making authenticated Gmail API calls)
- `user_about_me/{userId}` — the free-text context for AI suggestions (unrelated to email storage)

### How the "buckets" were determined
The bucket logic is **hardcoded in `client/src/pages/inbox/classify.js`** (430 lines). The categories were designed through an iterative conversation with Claude Code:

1. The initial set of 9 buckets was specified by the user in the first prompt (Hoovu, Lighght, Substacks, Marketing, Cold Outreach, Stanford, Banking, Real Convos, Other)
2. Classification rules were defined by the user (e.g., "Hoovu = any address contains rosebazaar.in", "Banking = sender matches HDFC, ICICI, SBI..." etc.)
3. Claude Code implemented these as a priority-ordered chain of `if` statements with early `continue`
4. Over several iterations, new buckets were added (Calendar, Auth Codes, Tech), existing ones were renamed (Substacks → Brain juice), sub-buckets were introduced, priority order was reshuffled, and edge cases were fixed (e.g., calendar invites from rosebazaar.in should go to Calendar not Hoovu; doc shares from `drive-shares-dm-noreply@google.com` should be Hoovu even though the sender domain is google.com)
5. The "Real Convos" detection works by fetching 500 sent emails on load, extracting all recipient addresses, and checking if an incoming email's sender appears in that set

No separate Claude chat exploration session was done to discover categories — they came from the user's own understanding of their inbox.

---

## 6. The Claude chat connector step

**No separate Claude chat session was used to discover bucket categories.** The user came into the build with a clear mental model of their inbox categories (Hoovu = company, Lighght = art project, Stanford = school, etc.) and specified them directly in their prompt to Claude Code.

The Claude API is used in this project for two things:
1. **News story processing** (the main Brief app) — summarisation, headline rewriting, concept extraction, Q&A
2. **Email suggestions** (the inbox "Emails you should send" feature) — a single structured prompt to `claude-sonnet-4-6` that receives user activity context and returns JSON with insights + email drafts

The bucket classification logic itself is pure JavaScript with regex patterns, domain matching, and address lookups — no AI is involved in classifying emails.

---

## 7. Build chronology

> **Note**: This project has no git history (no `.git` directory exists). The chronology below is reconstructed from the conversation history in this Claude Code session and the layered structure of the code.

### Phase 1: Dependencies & Server Infrastructure
**What was built**: Gmail service (`server/services/gmail.js`) with OAuth2 client management and Firestore token storage. Gmail routes (`server/routes/gmail.js`) with 9 initial endpoints (status, auth-url, callback, emails, sent, thread, star, trash, send). Route registration in `server/index.js`. Environment variable setup.

**Opening prompt** (paraphrased): "I want to add a private Gmail inbox dashboard at the route /inbox... Authentication: use whatever auth system is in place... Gmail connection: Use the Gmail API (OAuth 2.0)... Show a grid of 9 square-ish cards, each representing an email bucket... [detailed specification of all buckets, classification logic, bucket view, modal, animations, design requirements]"

**Course correction**: The original request asked for "Next.js, TypeScript, Tailwind, Framer Motion" but the existing project is React+Vite+Express with vanilla CSS. Claude Code detected the mismatch and asked the user — they chose to build within the existing stack.

### Phase 2: Client Classification + UI Shell
**What was built**: `classify.js` (email classification logic), `inboxApi.js` (API client), `InboxApp.jsx` (root component), `GmailConnect.jsx`, `BucketCard.jsx`, `InboxGrid.jsx`, `FlashCard.jsx`, `BucketView.jsx`, `EmailModal.jsx`. Modified `App.jsx` for `/inbox` routing. Added ~400 lines of inbox CSS to `App.css`.

**Key design**: The stacked-paper depth effect uses `::before` and `::after` pseudo-elements with CSS classes `bucket-card--depth-1/2/3` that increase rotation, offset, and box-shadow layers based on email count.

### Phase 3: First Deploy
**What was built**: Vite build + Firebase deploy.

**Course corrections**:
1. Build failed on unicode escape syntax (`\u{1F5D1}`) in JSX — fixed by replacing with literal emoji characters
2. `firebase deploy --only hosting` failed with auth error — needed interactive `firebase login` first
3. After deploy, `/inbox` showed the regular Brief homepage instead of InboxApp — the first deploy was done before the App.jsx routing change was in the build
4. "Connect Gmail" button gave 404 — functions hadn't been deployed yet, only hosting

### Phase 4: Gmail OAuth Setup
**What was built**: Configured Gmail OAuth credentials in Google Cloud Console, set env vars, deployed functions.

**Course correction**: User had to manually enable Gmail API in Google Cloud Console, add Gmail scopes to the OAuth consent screen, add their email as a test user (app was in Testing mode), and set the correct redirect URI. These are all GCP console steps, not code changes.

### Phase 5: Classification Refinements
**What was built**: Multiple rounds of classification updates:
- Changed from 9 to 11 buckets (added Google Calendar, Auth Codes)
- Reordered priority (Real Convos moved up, Substacks above Lighght)
- Added `Cc` header to email metadata fetch
- Fixed Hoovu to exclude user's own email from the rosebazaar.in check
- Made user email available from `/api/gmail/status` endpoint

### Phase 6: Tab Race Condition Fix
**Bug**: When switching between news tabs (World → State → World), stale API responses would overwrite the current tab's stories.

**Fix**: Added `activeTabRef` (a ref that always tracks the current tab) and checked `activeTabRef.current !== tab` before applying fetch results. Stale responses are silently discarded.

### Phase 7: Major UI Overhaul
**What was built**:
- Masthead changed to match Brief front page style (Lora 2.2rem, weight 400, date + location)
- Grid changed from 3 columns to 6 columns with smaller cards
- FlashCard made clickable anywhere (not just the expand button)
- EmailModal shows header info instantly while thread loads in background
- "Mark all as read" button in BucketView using Gmail `batchModify`
- Block/Unsubscribe button on flashcards (creates Gmail filter or sends mailto unsubscribe)
- "Emails you should send" feature — new Claude function, new server endpoint, SuggestEmails.jsx component

**New server endpoints added**: `POST /mark-read-batch`, `POST /block-sender`, `POST /unsubscribe/:id`, `POST /suggest-emails`

**Gmail scope change**: Added `gmail.settings.basic` for filter creation — required user to re-connect Gmail.

### Phase 8: Sub-Buckets + Calendar Refactor
**What was built**:
- Renamed Google Calendar → Calendar with sub-buckets (Google Calendar, Luma, Fireflies.ai, Event Invites)
- Added Documents Shared sub-bucket inside Hoovu
- Added Tech bucket with sub-buckets (GitHub, Google Billing, GoDaddy, Botosynthesis, Delhivery, Anthropic)
- Calendar now overrides Hoovu (calendar invites from rosebazaar.in go to Calendar)
- Document shares override everything (go to Hoovu > Documents Shared even from google.com senders)
- Sub-bucket filter chips UI in BucketView

### Phase 9: Starred Cross-Cutting + Suggest Banner
**What was built**: Starred emails now appear in BOTH the Starred bucket and their topical bucket. "Emails you should send" extracted from the grid into a full-width featured banner above the grid.

### Phase 10: Brain Juice + Source Expansion
**What was built**: Renamed Substacks → Brain juice. Added domains (the-captable.com, oliverburkeman.com, join1440.com, map-india.org, beehiiv.com) and specific address (wep-niti@gov.in). Expanded Tech with Delhivery, Anthropic, cloudplatform-noreply. Added luma-mail.com to Luma detection. Added comments-noreply@docs.google.com to Document Shared.

### Phase 11: About-Me Context + Favicons
**What was built**: "Your context" collapsible textarea in SuggestEmails where user pastes Claude.ai personalization text. Auto-saves to Firestore `user_about_me`. Fed into Claude suggestion prompt as primary context. Favicon generation: lowercase "b" on cream for Brief, "the brief / inbox" on cream for inbox.

---

## 8. The scheduled cloud function

**There is no scheduled cloud function in this project.** The entire backend is a single HTTP-triggered Cloud Function (`api`) that runs the Express app. There are no cron jobs, no scheduled data refreshes, no background workers.

Emails are fetched live from Gmail on every `/inbox` page load. The about-me text and Gmail tokens are persisted, but there is no periodic sync.

If a workshop participant asks about scheduling: deploying a scheduled function on Firebase requires the Blaze (pay-as-you-go) plan, uses `functions.pubsub.schedule('every 5 minutes')`, and runs in UTC by default (timezone can be set with `timeZone: 'Asia/Kolkata'`).

---

## 9. Deployment

### Exact commands
```bash
# Build the client (from client/ directory)
cd client && npm run build

# Deploy everything (from project root)
firebase deploy

# Deploy only hosting (faster, if no server changes)
firebase deploy --only hosting

# Deploy only functions (if only server code changed)
firebase deploy --only functions

# Deploy both
firebase deploy --only hosting,functions
```

### Live URL
- **The Brief**: https://the-b-590d2.web.app
- **The Brief Inbox**: https://the-b-590d2.web.app/inbox
- **Cloud Function**: https://us-central1-the-b-590d2.cloudfunctions.net/api

### Environment variables required

**`server/.env`** (loaded by `dotenv` on function startup):
```
GNEWS_API_KEY=...
NEWSAPI_KEY=...
ANTHROPIC_API_KEY=...              # Claude API key (sk-ant-...)
JWT_SECRET=...                     # 64-char random hex
GOOGLE_CLIENT_ID=...               # For Google Sign-In verification
GMAIL_CLIENT_ID=...                # OAuth client ID (web app type, with Gmail scopes)
GMAIL_CLIENT_SECRET=...            # OAuth client secret
GMAIL_REDIRECT_URI=https://the-b-590d2.web.app/inbox
RESEND_API_KEY=...
EMAIL_FROM=...
EMAIL_DEV_MODE=true                # Set to true to skip actual email sending
```

**`client/.env`**:
```
VITE_GOOGLE_CLIENT_ID=...          # Same Google Client ID (for the Sign-In button)
```

### GCP Console setup (not in code — manual steps)
1. Enable Gmail API in Google Cloud Console
2. Create OAuth2 web application credentials with redirect URI
3. Configure OAuth consent screen with Gmail scopes
4. Add user's email as a test user (while app is in Testing mode)
5. The `gmail.settings.basic` scope requires the consent screen to include it

---

## 10. Beginner stumbling blocks

### 1. Google OAuth configuration maze
**Issue**: Setting up Gmail OAuth requires 5+ steps across Google Cloud Console (enable API, create credentials, configure consent screen, add scopes, add test users, set redirect URIs). Each step is in a different sub-menu. Forgetting any one of them causes a cryptic error.
**Fastest unblock**: Walk through it live on a projector. Have a checklist handout. The redirect URI must exactly match `GMAIL_REDIRECT_URI` in `.env`.

### 2. "My changes aren't showing up after deploy"
**Issue**: The PWA service worker (`vite-plugin-pwa` with `registerType: 'autoUpdate'`) aggressively caches the old bundle. Deploying new code doesn't immediately replace what the user sees.
**Fastest unblock**: Hard-reload (Cmd+Shift+R). Or open DevTools → Application → Service Workers → "Unregister", then reload. Mention this upfront in the workshop.

### 3. Firebase Functions deploy fails or is slow
**Issue**: First deploy can take 3-5 minutes. If the user isn't on the Blaze plan, functions won't deploy at all (free Spark plan doesn't support outbound network calls from functions). Also, `firebase login` requires interactive browser auth and won't work in headless terminals.
**Fastest unblock**: Ensure everyone has Blaze plan enabled before the workshop (it's still free if usage is within free tier). Run `firebase login` as a pre-workshop setup step.

### 4. The "two OAuth clients" confusion
**Issue**: This project uses TWO different Google OAuth client IDs: one for Google Sign-In (one-tap, client-side only, no secret) and one for Gmail API access (server-side, with client secret). Beginners will conflate them.
**Fastest unblock**: Explain: "Sign-In client = who you are. Gmail client = permission to read your email. They're separate permissions using separate credentials."

### 5. Vanilla CSS at 2,400 lines
**Issue**: All styles live in a single `App.css` file. Beginners will struggle to find where a specific style is defined. There's no component-scoped CSS, no Tailwind utility classes to grep for, no CSS modules.
**Fastest unblock**: Use browser DevTools "Inspect Element" → it shows the CSS class name → Cmd+F in `App.css`. Teach this workflow explicitly. All inbox styles are grouped at the bottom of the file under the `/* INBOX DASHBOARD */` comment header.

---

## 11. Screenshots

**No screenshot files exist in the repository.** There are no files in `public/`, `docs/`, or `screenshots/` directories containing screenshots. The `README.md` does not reference any screenshots.

You will need to capture screenshots of:
1. The landing grid with bucket cards (showing depth effect and email counts)
2. A bucket view with flashcard grid and sub-bucket filter chips
3. The email modal showing a full thread
4. The "Emails you should send" view with the about-me editor and generated suggestions
5. The Gmail Connect screen
6. The flashcard hover state showing action buttons (Star, Trash, Reply, Block)
7. Mobile view (3-column grid)
