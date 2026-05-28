import { getToken } from '../../auth.js';

const BASE = '/api/gmail';

async function req(method, path, body) {
  const token = getToken();
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Network error' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const gmailApi = {
  getStatus: () => req('GET', '/status'),
  getAuthUrl: () => req('GET', '/auth-url'),
  callback: (code) => req('GET', `/callback?code=${encodeURIComponent(code)}`),
  getEmails: () => req('GET', '/emails'),
  getSentContacts: () => req('GET', '/sent'),
  getThread: (threadId) => req('GET', `/thread/${threadId}`),
  starMessage: (id, starred) => req('POST', `/star/${id}`, { starred }),
  trashMessage: (id) => req('POST', `/trash/${id}`),
  sendReply: (threadId, to, subject, body, inReplyTo, references) =>
    req('POST', '/send', { threadId, to, subject, body, inReplyTo, references }),
  markReadBatch: (ids) => req('POST', '/mark-read-batch', { ids }),
  blockSender: (email) => req('POST', '/block-sender', { email }),
  unsubscribe: async (id) => {
    const result = await req('POST', `/unsubscribe/${id}`);
    if (result && result.method === 'http' && result.url) {
      window.open(result.url, '_blank', 'noopener,noreferrer');
    }
    return result;
  },
  suggestEmails: () => req('POST', '/suggest-emails'),
  getAboutMe: () => req('GET', '/about-me'),
  saveAboutMe: (text) => req('PUT', '/about-me', { text }),
  getCalendarToday: () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    return req('GET', `/calendar/today?tz=${encodeURIComponent(tz)}`);
  },
  getInboxConfig: () => req('GET', '/inbox-config'),
  saveInboxConfig: (config) => req('PUT', '/inbox-config', { config }),
};
