/**
 * Config-driven email classifier.
 *
 * A config is { buckets: Bucket[] } where each bucket has an ordered list of rules.
 * Buckets are evaluated in array order; the first matching bucket wins, except for
 * buckets marked crossCutting (e.g. Starred) which match in addition to the primary.
 *
 * Within a bucket, rules are OR'd (any rule match = bucket match). To express AND,
 * split into sub-buckets or create multiple buckets.
 *
 * If a bucket has subBuckets, after the email is assigned to the bucket the
 * sub-buckets are evaluated in order and the first match sets email.subBucket.
 */

import { genericDefaultConfig } from './inboxConfigDefaults.js';

// ─── Helpers ────────────────────────────────────────────────────────────────

function getDomain(email) {
  if (!email) return '';
  const at = email.lastIndexOf('@');
  return at >= 0 ? email.slice(at + 1).toLowerCase() : '';
}

function parseAddresses(headerValue) {
  if (!headerValue) return [];
  return headerValue.split(',')
    .map(s => {
      const m = s.match(/<(.+?)>/);
      return (m ? m[1] : s).trim().toLowerCase();
    })
    .filter(Boolean);
}

function safeRegex(pattern) {
  try { return new RegExp(pattern, 'i'); }
  catch { return null; }
}

// ─── Rule evaluator ─────────────────────────────────────────────────────────

function ruleMatches(rule, email, ctx) {
  const { userEmail, sentContacts } = ctx;
  const senderEmail = (email.from?.email || '').toLowerCase();
  const senderName  = (email.from?.name  || '').toLowerCase();
  const senderDomain = getDomain(senderEmail);
  const subject = (email.subject || '');
  const subjectLower = subject.toLowerCase();

  switch (rule.type) {
    case 'sender-email':
      return senderEmail === (rule.value || '').toLowerCase();

    case 'sender-email-in':
      return (rule.value || []).some(v => v.toLowerCase() === senderEmail);

    case 'sender-domain':
      return senderDomain === (rule.value || '').toLowerCase();

    case 'sender-domain-in':
      return (rule.value || []).some(v => senderDomain === v.toLowerCase());

    case 'sender-domain-ends': {
      const val = (rule.value || '').toLowerCase();
      if (!val) return false;
      return senderDomain === val || senderDomain.endsWith('.' + val) || senderDomain.endsWith(val);
    }

    case 'sender-name-contains': {
      const val = (rule.value || '').toLowerCase();
      return val ? senderName.includes(val) : false;
    }

    case 'sender-or-name-contains-any': {
      const combined = senderName + ' ' + senderEmail;
      return (rule.value || []).some(v => combined.includes((v || '').toLowerCase()));
    }

    case 'any-address-contains': {
      const val = (rule.value || '').toLowerCase();
      if (!val) return false;
      const userLower = (userEmail || '').toLowerCase();
      const addrs = [senderEmail, ...parseAddresses(email.to), ...parseAddresses(email.cc || '')];
      const filtered = rule.excludeSelf ? addrs.filter(a => a && a !== userLower) : addrs;
      return filtered.some(a => a.includes(val));
    }

    case 'subject-contains': {
      const val = (rule.value || '').toLowerCase();
      return val ? subjectLower.includes(val) : false;
    }

    case 'subject-regex': {
      const re = safeRegex(rule.value || '');
      return re ? re.test(subject) : false;
    }

    case 'subject-regex-any':
      return (rule.value || []).some(p => {
        const re = safeRegex(p);
        return re ? re.test(subject) : false;
      });

    case 'has-header': {
      const header = (rule.value || '').toLowerCase();
      if (header === 'list-unsubscribe') return !!email.listUnsubscribe;
      if (header === 'x-mailer')         return !!email.xMailer;
      if (header === 'reply-to')         return !!email.replyTo;
      return false;
    }

    case 'is-starred':
      return !!email.isStarred;

    case 'is-known-sender':
      return sentContacts ? sentContacts.has(senderEmail) : false;

    default:
      return false;
  }
}

function bucketMatches(bucket, email, ctx) {
  if (!bucket.rules || bucket.rules.length === 0) return false;
  return bucket.rules.some(r => ruleMatches(r, email, ctx));
}

function firstMatchingSubBucket(subBuckets, email, ctx) {
  if (!subBuckets || subBuckets.length === 0) return null;
  for (const sub of subBuckets) {
    if (bucketMatches(sub, email, ctx)) return sub.id;
  }
  return null;
}

// ─── Public: classify ──────────────────────────────────────────────────────

/**
 * Classify emails into buckets based on a user-defined config.
 *
 * @param {Array}  emails        - raw email objects from /api/gmail/emails
 * @param {Set}    sentContacts  - lowercase sender emails the user has written to
 * @param {string} userEmail     - the signed-in user's email (for self-exclusion rules)
 * @param {Object} config        - { buckets: Bucket[] }. Defaults to genericDefaultConfig().
 * @returns {{ order: string[], labels: {id:string}, buckets: {[id]: Email[]} }}
 */
export function classifyEmails(emails, sentContacts, userEmail, config) {
  const cfg = config || genericDefaultConfig();
  const ctx = { userEmail, sentContacts };

  const order = cfg.buckets.map(b => b.id);
  const labels = {};
  const buckets = {};
  cfg.buckets.forEach(b => { labels[b.id] = b.name; buckets[b.id] = []; });

  // Find the fallback bucket: the *last* bucket with no rules. Anything
  // unmatched lands here. If none exists, unmatched emails are silently dropped.
  const fallbackId = [...cfg.buckets].reverse().find(b => !b.rules || b.rules.length === 0)?.id;

  for (const email of emails) {
    let assignedPrimary = false;

    for (const bucket of cfg.buckets) {
      const hasRules = bucket.rules && bucket.rules.length > 0;
      if (!hasRules) continue; // skip fallback during pass 1

      if (bucketMatches(bucket, email, ctx)) {
        // Apply sub-bucket if present
        const subId = firstMatchingSubBucket(bucket.subBuckets, email, ctx);
        const target = subId ? { ...email, subBucket: subId } : email;

        buckets[bucket.id].push(target);

        if (bucket.crossCutting) {
          // cross-cutting: keep searching for a primary
          continue;
        } else {
          assignedPrimary = true;
          break;
        }
      }
    }

    if (!assignedPrimary && fallbackId) {
      buckets[fallbackId].push(email);
    }
  }

  return { order, labels, buckets };
}

// ─── Sub-bucket metadata helper (used by BucketView filter chips) ──────────

/**
 * Given a bucket config by id, return its sub-buckets for use in filter chips.
 * Prepends the 'All' chip automatically.
 */
export function subBucketsFor(config, bucketId) {
  if (!config) return null;
  const bucket = config.buckets.find(b => b.id === bucketId);
  if (!bucket || !bucket.subBuckets || bucket.subBuckets.length === 0) return null;
  return [
    { id: 'all', name: 'All' },
    ...bucket.subBuckets.map(sb => ({ id: sb.id, name: sb.name })),
  ];
}

// ─── Back-compat constants (legacy imports) ─────────────────────────────────
// Kept so older components keep compiling. Once everything uses config, remove.

export const BLOCKABLE_BUCKETS = new Set([
  'brain-juice', 'marketing', 'cold-outreach', 'banking', 'other',
  // legacy ids too
  'substacks', 'coldOutreach',
]);
