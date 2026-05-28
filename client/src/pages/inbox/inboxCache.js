/**
 * Stale-while-revalidate cache for inbox emails + sent contacts.
 * Scoped to the authenticated user's email so switching accounts doesn't
 * show another user's cached data.
 *
 * Stored in localStorage under a single key. ~400KB typical size for 200
 * messages + 500 sent recipients; well under the 5MB origin limit.
 */

const CACHE_KEY = 'brief_inbox_cache_v1';

export function getInboxCache(userEmail) {
  if (!userEmail) return null;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed.userEmail?.toLowerCase() !== userEmail.toLowerCase()) return null;
    if (!Array.isArray(parsed.emails)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setInboxCache({ userEmail, emails, sentContacts }) {
  if (!userEmail) return;
  try {
    const data = {
      userEmail: userEmail.toLowerCase(),
      emails,
      sentContacts,
      updatedAt: Date.now(),
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
  } catch (err) {
    // Quota exceeded or serialisation error — fail silently
    console.warn('Inbox cache write failed:', err);
  }
}

export function clearInboxCache() {
  try { localStorage.removeItem(CACHE_KEY); } catch {}
}

// ── Mutation helpers (keep cache in sync with optimistic UI changes) ──

export function removeCachedEmail(userEmail, emailId) {
  const cache = getInboxCache(userEmail);
  if (!cache) return;
  setInboxCache({
    userEmail,
    emails: cache.emails.filter(e => e.id !== emailId),
    sentContacts: cache.sentContacts,
  });
}

export function updateCachedEmail(userEmail, emailId, patch) {
  const cache = getInboxCache(userEmail);
  if (!cache) return;
  setInboxCache({
    userEmail,
    emails: cache.emails.map(e => (e.id === emailId ? { ...e, ...patch } : e)),
    sentContacts: cache.sentContacts,
  });
}

export function markCachedReadBatch(userEmail, ids) {
  const cache = getInboxCache(userEmail);
  if (!cache) return;
  const idSet = new Set(ids);
  setInboxCache({
    userEmail,
    emails: cache.emails.map(e => (idSet.has(e.id) ? { ...e, isUnread: false } : e)),
    sentContacts: cache.sentContacts,
  });
}
