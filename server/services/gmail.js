const { google } = require('googleapis');
const { db } = require('./db');

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.settings.basic',
  'https://www.googleapis.com/auth/calendar.readonly',
];

const GMAIL_CLIENT_ID = process.env.GMAIL_CLIENT_ID;
const GMAIL_CLIENT_SECRET = process.env.GMAIL_CLIENT_SECRET;
const GMAIL_REDIRECT_URI = process.env.GMAIL_REDIRECT_URI;

function createOAuth2Client() {
  return new google.auth.OAuth2(GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REDIRECT_URI);
}

function getAuthUrl(state) {
  const client = createOAuth2Client();
  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
    state,
  });
}

async function exchangeCode(code) {
  const client = createOAuth2Client();
  const { tokens } = await client.getToken(code);
  return tokens;
}

async function storeTokens(userId, tokens) {
  await db.collection('gmail_tokens').doc(userId).set({
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token || null,
    expiry_date: tokens.expiry_date || null,
    scope: tokens.scope || null,
    updated_at: Date.now(),
  }, { merge: true });
}

async function getStoredTokens(userId) {
  const doc = await db.collection('gmail_tokens').doc(userId).get();
  if (!doc.exists) return null;
  return doc.data();
}

async function getAuthedClient(userId) {
  const tokens = await getStoredTokens(userId);
  if (!tokens) return null;

  const client = createOAuth2Client();
  client.setCredentials({
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expiry_date: tokens.expiry_date,
  });

  // Auto-refresh listener — persist new tokens
  client.on('tokens', async (newTokens) => {
    const update = { updated_at: Date.now() };
    if (newTokens.access_token) update.access_token = newTokens.access_token;
    if (newTokens.refresh_token) update.refresh_token = newTokens.refresh_token;
    if (newTokens.expiry_date) update.expiry_date = newTokens.expiry_date;
    await db.collection('gmail_tokens').doc(userId).set(update, { merge: true });
  });

  return client;
}

async function getGmailClient(userId) {
  const auth = await getAuthedClient(userId);
  if (!auth) return null;
  return google.gmail({ version: 'v1', auth });
}

module.exports = {
  SCOPES,
  getAuthUrl,
  exchangeCode,
  storeTokens,
  getStoredTokens,
  getAuthedClient,
  getGmailClient,
};
