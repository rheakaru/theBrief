const express = require('express');
const { google } = require('googleapis');
const {
  getAuthUrl,
  exchangeCode,
  storeTokens,
  getStoredTokens,
  getGmailClient,
  getAuthedClient,
} = require('../services/gmail');
const { db } = require('../services/db');
const { suggestEmails: suggestEmailsClaude } = require('../services/claude');

const router = express.Router();

// ─── GET /api/gmail/status ───────────────────────────────────────────────────
router.get('/status', async (req, res) => {
  try {
    const tokens = await getStoredTokens(req.user.userId);
    res.json({ connected: !!tokens, email: req.user.email || null });
  } catch (err) {
    console.error('gmail status error:', err);
    res.status(500).json({ error: 'Failed to check Gmail status' });
  }
});

// ─── GET /api/gmail/auth-url ─────────────────────────────────────────────────
router.get('/auth-url', (req, res) => {
  try {
    const url = getAuthUrl(req.user.userId);
    res.json({ url });
  } catch (err) {
    console.error('gmail auth-url error:', err);
    res.status(500).json({ error: 'Failed to generate auth URL' });
  }
});

// ─── GET /api/gmail/callback ─────────────────────────────────────────────────
router.get('/callback', async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) return res.status(400).json({ error: 'Missing code parameter' });

    const tokens = await exchangeCode(code);
    await storeTokens(req.user.userId, tokens);
    res.json({ ok: true });
  } catch (err) {
    console.error('gmail callback error:', err);
    res.status(500).json({ error: 'Failed to exchange Gmail token' });
  }
});

// ─── Helper: parse email address from header ─────────────────────────────────
function parseEmailAddress(headerValue) {
  if (!headerValue) return { name: '', email: '' };
  const match = headerValue.match(/^(.+?)\s*<(.+?)>$/);
  if (match) return { name: match[1].replace(/"/g, '').trim(), email: match[2].toLowerCase() };
  return { name: '', email: headerValue.toLowerCase().trim() };
}

function getHeader(headers, name) {
  const h = headers.find(h => h.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : null;
}

// ─── GET /api/gmail/emails ───────────────────────────────────────────────────
router.get('/emails', async (req, res) => {
  try {
    const gmail = await getGmailClient(req.user.userId);
    if (!gmail) return res.status(401).json({ error: 'Gmail not connected' });

    // Fetch up to 200 inbox messages
    const listRes = await gmail.users.messages.list({
      userId: 'me',
      labelIds: ['INBOX'],
      maxResults: 200,
    });

    const messageIds = (listRes.data.messages || []).map(m => m.id);
    if (!messageIds.length) return res.json({ emails: [] });

    // Batch-fetch metadata for all messages
    const emails = await Promise.all(
      messageIds.map(async (id) => {
        try {
          const msg = await gmail.users.messages.get({
            userId: 'me',
            id,
            format: 'metadata',
            metadataHeaders: ['From', 'To', 'Cc', 'Subject', 'Date', 'List-Unsubscribe', 'X-Mailer', 'Reply-To'],
          });
          const headers = msg.data.payload.headers || [];
          const from = parseEmailAddress(getHeader(headers, 'From'));
          const to = getHeader(headers, 'To') || '';
          const cc = getHeader(headers, 'Cc') || '';

          return {
            id: msg.data.id,
            threadId: msg.data.threadId,
            snippet: msg.data.snippet,
            labelIds: msg.data.labelIds || [],
            isUnread: (msg.data.labelIds || []).includes('UNREAD'),
            isStarred: (msg.data.labelIds || []).includes('STARRED'),
            from,
            to,
            cc,
            subject: getHeader(headers, 'Subject') || '(no subject)',
            date: getHeader(headers, 'Date') || '',
            internalDate: msg.data.internalDate,
            listUnsubscribe: getHeader(headers, 'List-Unsubscribe'),
            xMailer: getHeader(headers, 'X-Mailer'),
            replyTo: getHeader(headers, 'Reply-To'),
          };
        } catch (e) {
          console.error(`Failed to fetch message ${id}:`, e.message);
          return null;
        }
      })
    );

    res.json({ emails: emails.filter(Boolean) });
  } catch (err) {
    console.error('gmail emails error:', err);
    res.status(500).json({ error: 'Failed to fetch emails' });
  }
});

// ─── GET /api/gmail/sent ─────────────────────────────────────────────────────
router.get('/sent', async (req, res) => {
  try {
    const gmail = await getGmailClient(req.user.userId);
    if (!gmail) return res.status(401).json({ error: 'Gmail not connected' });

    let allRecipients = new Set();
    let pageToken = null;
    let fetched = 0;

    // Paginate through sent messages, up to 500
    while (fetched < 500) {
      const listRes = await gmail.users.messages.list({
        userId: 'me',
        labelIds: ['SENT'],
        maxResults: Math.min(100, 500 - fetched),
        pageToken: pageToken || undefined,
      });

      const messages = listRes.data.messages || [];
      if (!messages.length) break;

      // Batch fetch To headers
      await Promise.all(
        messages.map(async (m) => {
          try {
            const msg = await gmail.users.messages.get({
              userId: 'me',
              id: m.id,
              format: 'metadata',
              metadataHeaders: ['To', 'Cc'],
            });
            const headers = msg.data.payload.headers || [];
            const to = getHeader(headers, 'To') || '';
            const cc = getHeader(headers, 'Cc') || '';

            // Parse all recipient addresses
            [to, cc].forEach(field => {
              field.split(',').forEach(addr => {
                const parsed = parseEmailAddress(addr.trim());
                if (parsed.email) allRecipients.add(parsed.email);
              });
            });
          } catch (e) {
            // Skip individual message errors
          }
        })
      );

      fetched += messages.length;
      pageToken = listRes.data.nextPageToken;
      if (!pageToken) break;
    }

    res.json({ recipients: [...allRecipients] });
  } catch (err) {
    console.error('gmail sent error:', err);
    res.status(500).json({ error: 'Failed to fetch sent contacts' });
  }
});

// ─── GET /api/gmail/thread/:id ───────────────────────────────────────────────
router.get('/thread/:id', async (req, res) => {
  try {
    const gmail = await getGmailClient(req.user.userId);
    if (!gmail) return res.status(401).json({ error: 'Gmail not connected' });

    const thread = await gmail.users.threads.get({
      userId: 'me',
      id: req.params.id,
      format: 'full',
    });

    const messages = (thread.data.messages || []).map(msg => {
      const headers = msg.payload.headers || [];
      const from = parseEmailAddress(getHeader(headers, 'From'));
      const to = getHeader(headers, 'To') || '';
      const subject = getHeader(headers, 'Subject') || '(no subject)';
      const date = getHeader(headers, 'Date') || '';
      const messageId = getHeader(headers, 'Message-ID') || '';

      // Extract body
      let body = '';
      let bodyHtml = '';
      function extractBody(part) {
        if (!part) return;
        if (part.mimeType === 'text/plain' && part.body && part.body.data) {
          body = Buffer.from(part.body.data, 'base64url').toString('utf-8');
        }
        if (part.mimeType === 'text/html' && part.body && part.body.data) {
          bodyHtml = Buffer.from(part.body.data, 'base64url').toString('utf-8');
        }
        if (part.parts) part.parts.forEach(extractBody);
      }
      extractBody(msg.payload);

      return {
        id: msg.id,
        from,
        to,
        subject,
        date,
        messageId,
        body,
        bodyHtml,
        isUnread: (msg.labelIds || []).includes('UNREAD'),
      };
    });

    res.json({ messages });
  } catch (err) {
    console.error('gmail thread error:', err);
    res.status(500).json({ error: 'Failed to fetch thread' });
  }
});

// ─── POST /api/gmail/star/:id ────────────────────────────────────────────────
router.post('/star/:id', async (req, res) => {
  try {
    const gmail = await getGmailClient(req.user.userId);
    if (!gmail) return res.status(401).json({ error: 'Gmail not connected' });

    const { starred } = req.body; // true to star, false to unstar
    await gmail.users.messages.modify({
      userId: 'me',
      id: req.params.id,
      requestBody: starred
        ? { addLabelIds: ['STARRED'] }
        : { removeLabelIds: ['STARRED'] },
    });

    res.json({ ok: true, starred });
  } catch (err) {
    console.error('gmail star error:', err);
    res.status(500).json({ error: 'Failed to star message' });
  }
});

// ─── POST /api/gmail/trash/:id ───────────────────────────────────────────────
router.post('/trash/:id', async (req, res) => {
  try {
    const gmail = await getGmailClient(req.user.userId);
    if (!gmail) return res.status(401).json({ error: 'Gmail not connected' });

    await gmail.users.messages.trash({ userId: 'me', id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    console.error('gmail trash error:', err);
    res.status(500).json({ error: 'Failed to trash message' });
  }
});

// ─── POST /api/gmail/send ────────────────────────────────────────────────────
router.post('/send', async (req, res) => {
  try {
    const gmail = await getGmailClient(req.user.userId);
    if (!gmail) return res.status(401).json({ error: 'Gmail not connected' });

    const { threadId, to, subject, body, inReplyTo, references } = req.body;
    if (!to || !body) return res.status(400).json({ error: 'to and body are required' });

    // Build RFC 2822 message
    const lines = [
      `To: ${to}`,
      `Subject: ${subject || ''}`,
      'Content-Type: text/plain; charset=utf-8',
    ];
    if (inReplyTo) lines.push(`In-Reply-To: ${inReplyTo}`);
    if (references) lines.push(`References: ${references}`);
    lines.push('', body);

    const raw = Buffer.from(lines.join('\r\n'))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const sendRes = await gmail.users.messages.send({
      userId: 'me',
      requestBody: {
        raw,
        threadId: threadId || undefined,
      },
    });

    res.json({ ok: true, messageId: sendRes.data.id });
  } catch (err) {
    console.error('gmail send error:', err);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// ─── POST /api/gmail/mark-read-batch ─────────────────────────────────────────
router.post('/mark-read-batch', async (req, res) => {
  try {
    const gmail = await getGmailClient(req.user.userId);
    if (!gmail) return res.status(401).json({ error: 'Gmail not connected' });

    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.json({ ok: true, modified: 0 });
    }

    // batchModify supports up to 1000 ids per call
    const chunks = [];
    for (let i = 0; i < ids.length; i += 1000) {
      chunks.push(ids.slice(i, i + 1000));
    }

    for (const chunk of chunks) {
      await gmail.users.messages.batchModify({
        userId: 'me',
        requestBody: {
          ids: chunk,
          removeLabelIds: ['UNREAD'],
        },
      });
    }

    res.json({ ok: true, modified: ids.length });
  } catch (err) {
    console.error('gmail mark-read-batch error:', err);
    res.status(500).json({ error: 'Failed to mark messages as read' });
  }
});

// ─── POST /api/gmail/block-sender ────────────────────────────────────────────
// Creates a Gmail filter that auto-trashes future emails from a sender
router.post('/block-sender', async (req, res) => {
  try {
    const auth = await getAuthedClient(req.user.userId);
    if (!auth) return res.status(401).json({ error: 'Gmail not connected' });

    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'email is required' });

    const gmailFull = google.gmail({ version: 'v1', auth });
    await gmailFull.users.settings.filters.create({
      userId: 'me',
      requestBody: {
        criteria: { from: email },
        action: {
          addLabelIds: ['TRASH'],
          removeLabelIds: ['INBOX'],
        },
      },
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('gmail block-sender error:', err);
    // Common failure: missing scope, user must reconnect
    if (err.code === 403 || /scope/i.test(err.message || '')) {
      return res.status(403).json({ error: 'Reconnect Gmail to grant blocking permissions' });
    }
    res.status(500).json({ error: 'Failed to block sender' });
  }
});

// ─── POST /api/gmail/unsubscribe/:id ─────────────────────────────────────────
// For emails with List-Unsubscribe header. Returns the unsubscribe URL to
// open (for http links) or attempts a mailto unsubscribe.
router.post('/unsubscribe/:id', async (req, res) => {
  try {
    const gmail = await getGmailClient(req.user.userId);
    if (!gmail) return res.status(401).json({ error: 'Gmail not connected' });

    const msg = await gmail.users.messages.get({
      userId: 'me',
      id: req.params.id,
      format: 'metadata',
      metadataHeaders: ['List-Unsubscribe', 'List-Unsubscribe-Post', 'From'],
    });
    const headers = msg.data.payload.headers || [];
    const listUnsub = getHeader(headers, 'List-Unsubscribe');
    if (!listUnsub) {
      return res.status(400).json({ error: 'No unsubscribe header found' });
    }

    // Extract all URIs from the header (comma-separated, wrapped in < >)
    const matches = [...listUnsub.matchAll(/<([^>]+)>/g)].map(m => m[1]);
    const mailto = matches.find(u => u.startsWith('mailto:'));
    const httpUrl = matches.find(u => u.startsWith('http://') || u.startsWith('https://'));

    // Prefer sending a mailto unsubscribe via Gmail itself (silent to the user)
    if (mailto) {
      const addr = mailto.replace(/^mailto:/, '').split('?')[0];
      const lines = [
        `To: ${addr}`,
        'Subject: unsubscribe',
        'Content-Type: text/plain; charset=utf-8',
        '',
        'unsubscribe',
      ];
      const raw = Buffer.from(lines.join('\r\n'))
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      try {
        await gmail.users.messages.send({
          userId: 'me',
          requestBody: { raw },
        });
      } catch (e) {
        console.error('mailto unsubscribe send failed:', e.message);
      }
      return res.json({ ok: true, method: 'mailto' });
    }

    if (httpUrl) {
      // Return URL for the client to open in a new tab
      return res.json({ ok: true, method: 'http', url: httpUrl });
    }

    res.status(400).json({ error: 'Unrecognized unsubscribe format' });
  } catch (err) {
    console.error('gmail unsubscribe error:', err);
    res.status(500).json({ error: 'Failed to unsubscribe' });
  }
});

// ─── GET /api/gmail/calendar/today ───────────────────────────────────────────
router.get('/calendar/today', async (req, res) => {
  try {
    const auth = await getAuthedClient(req.user.userId);
    if (!auth) return res.status(401).json({ error: 'Gmail not connected' });

    const calendar = google.calendar({ version: 'v3', auth });

    // Local day boundaries — use the client timezone if passed, else default
    const tz = req.query.tz || 'Asia/Kolkata';
    const now = new Date();
    // Work in YYYY-MM-DD for the requested tz
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    const dateStr = fmt.format(now); // e.g. "2026-04-23"
    const dayStart = new Date(`${dateStr}T00:00:00`);
    const dayEnd = new Date(`${dateStr}T23:59:59`);

    const { data } = await calendar.events.list({
      calendarId: 'primary',
      timeMin: dayStart.toISOString(),
      timeMax: dayEnd.toISOString(),
      singleEvents: true,
      orderBy: 'startTime',
      maxResults: 100,
    });

    const events = (data.items || []).map(e => ({
      id: e.id,
      summary: e.summary || '(no title)',
      description: e.description || '',
      location: e.location || '',
      start: e.start?.dateTime || e.start?.date || null,
      end: e.end?.dateTime || e.end?.date || null,
      allDay: !e.start?.dateTime, // date-only events are all-day
      status: e.status,
      hangoutLink: e.hangoutLink || null,
      htmlLink: e.htmlLink || null,
      attendees: (e.attendees || []).map(a => ({
        email: a.email,
        name: a.displayName,
        responseStatus: a.responseStatus,
      })),
    }));

    res.json({ events, date: dateStr, tz });
  } catch (err) {
    console.error('calendar today error:', err);
    if (err.code === 403 || /insufficient.*permission/i.test(err.message || '') || /scope/i.test(err.message || '')) {
      return res.status(403).json({ error: 'Reconnect Gmail to grant calendar access', needsReconnect: true });
    }
    res.status(500).json({ error: 'Failed to fetch calendar events' });
  }
});

// ─── GET /api/gmail/inbox-config ─────────────────────────────────────────────
// Returns the user's bucket config. If none exists, seeds one from the default
// template (the signed-in user's email is passed client-side when selecting).
router.get('/inbox-config', async (req, res) => {
  try {
    const doc = await db.collection('user_inbox_config').doc(req.user.userId).get();
    if (doc.exists) {
      res.json({ config: doc.data() });
    } else {
      res.json({ config: null }); // client picks default and saves on next PUT
    }
  } catch (err) {
    console.error('get inbox-config error:', err);
    res.status(500).json({ error: 'Failed to fetch inbox config' });
  }
});

// ─── PUT /api/gmail/inbox-config ─────────────────────────────────────────────
router.put('/inbox-config', async (req, res) => {
  try {
    const { config } = req.body;
    if (!config || !Array.isArray(config.buckets)) {
      return res.status(400).json({ error: 'config.buckets is required' });
    }
    // Persist with server-side timestamp
    const toWrite = { ...config, updatedAt: Date.now() };
    await db.collection('user_inbox_config').doc(req.user.userId).set(toWrite);
    res.json({ ok: true, config: toWrite });
  } catch (err) {
    console.error('save inbox-config error:', err);
    res.status(500).json({ error: 'Failed to save inbox config' });
  }
});

// ─── GET /api/gmail/about-me ─────────────────────────────────────────────────
router.get('/about-me', async (req, res) => {
  try {
    const doc = await db.collection('user_about_me').doc(req.user.userId).get();
    res.json({ text: doc.exists ? doc.data().text : '' });
  } catch (err) {
    console.error('get about-me error:', err);
    res.status(500).json({ error: 'Failed to fetch about-me' });
  }
});

// ─── PUT /api/gmail/about-me ─────────────────────────────────────────────────
router.put('/about-me', async (req, res) => {
  try {
    const { text } = req.body;
    if (typeof text !== 'string') return res.status(400).json({ error: 'text is required' });
    await db.collection('user_about_me').doc(req.user.userId).set({
      text,
      updated_at: Date.now(),
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('save about-me error:', err);
    res.status(500).json({ error: 'Failed to save about-me' });
  }
});

// ─── POST /api/gmail/suggest-emails ──────────────────────────────────────────
// Calls Claude with user activity to suggest emails to send
router.post('/suggest-emails', async (req, res) => {
  try {
    const userId = req.user.userId;
    const userEmail = req.user.email;

    // Gather user activity
    const [userDoc, aboutMeDoc, interestsSnap, learnedSnap, followedSnap, notesSnap] = await Promise.all([
      db.collection('users').doc(userId).get(),
      db.collection('user_about_me').doc(userId).get(),
      db.collection('user_interests').where('user_id', '==', userId).get(),
      db.collection('learned_concepts').where('user_id', '==', userId)
        .orderBy('learned_at', 'desc').limit(30).get().catch(() => ({ docs: [] })),
      db.collection('story_follow').where('user_id', '==', userId)
        .orderBy('followed_at', 'desc').limit(20).get().catch(() => ({ docs: [] })),
      db.collection('story_notes').where('user_id', '==', userId)
        .orderBy('created_at', 'desc').limit(20).get().catch(() => ({ docs: [] })),
    ]);

    const profile = userDoc.exists ? userDoc.data() : {};
    const interests = interestsSnap.docs.map(d => d.data().topic || d.data().display_label).filter(Boolean);
    const learned = learnedSnap.docs.map(d => {
      const data = d.data();
      return { label: data.label, short: data.short };
    });
    const followed = followedSnap.docs.map(d => {
      const data = d.data();
      return { lead: data.lead, paragraph: data.paragraph };
    });
    const notes = notesSnap.docs.map(d => {
      const data = d.data();
      return { text: data.text, storyKey: data.story_key };
    });

    const aboutMe = aboutMeDoc.exists ? aboutMeDoc.data().text : '';

    const userData = {
      email: userEmail,
      aboutMe,
      location: [profile.location_city, profile.location_state, profile.location_country]
        .filter(Boolean).join(', '),
      interests,
      learnedConcepts: learned,
      followedStories: followed,
      storyNotes: notes,
    };

    const result = await suggestEmailsClaude(userData);
    res.json(result);
  } catch (err) {
    console.error('suggest-emails error:', err);
    res.status(500).json({ error: 'Failed to generate suggestions' });
  }
});

module.exports = router;
