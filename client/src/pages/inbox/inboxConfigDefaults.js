/**
 * Default inbox configurations (shared between server seeding and client reset).
 *
 * Config shape:
 *   { buckets: Bucket[], updatedAt: number }
 *
 * Bucket shape:
 *   { id, name, crossCutting?, rules[], subBuckets?[] }
 *
 * Rule types are documented in RULE_TYPES below.
 */

export const RULE_TYPES = [
  { type: 'sender-email',             label: 'Sender email is',             valueKind: 'string'     },
  { type: 'sender-email-in',          label: 'Sender email is one of',      valueKind: 'string-list'},
  { type: 'sender-domain',            label: 'Sender domain is',            valueKind: 'string'     },
  { type: 'sender-domain-in',         label: 'Sender domain is one of',     valueKind: 'string-list'},
  { type: 'sender-domain-ends',       label: 'Sender domain ends with',     valueKind: 'string'     },
  { type: 'sender-name-contains',     label: 'Sender name contains',        valueKind: 'string'     },
  { type: 'sender-or-name-contains-any', label: 'Sender name/email contains any of', valueKind: 'string-list' },
  { type: 'any-address-contains',     label: 'Any thread address contains', valueKind: 'string'     },
  { type: 'subject-contains',         label: 'Subject contains',            valueKind: 'string'     },
  { type: 'subject-regex',            label: 'Subject matches regex',       valueKind: 'string'     },
  { type: 'subject-regex-any',        label: 'Subject matches any regex',   valueKind: 'string-list'},
  { type: 'has-header',               label: 'Has header',                  valueKind: 'string'     },
  { type: 'is-starred',               label: 'Is starred',                  valueKind: 'none'       },
  { type: 'is-known-sender',          label: 'Sender is in my contacts',    valueKind: 'none'       },
];

// Simple UUID generator for client-side id creation
export function newId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

// ─── Generic starter template (shown to any new user) ──────────────────────

export function genericDefaultConfig() {
  return {
    buckets: [
      {
        id: 'starred',
        name: 'Starred',
        crossCutting: true,
        rules: [{ type: 'is-starred' }],
      },
      {
        id: 'real-convos',
        name: 'Real Convos',
        rules: [{ type: 'is-known-sender' }],
      },
      {
        id: 'newsletters',
        name: 'Newsletters',
        rules: [
          { type: 'sender-domain-in', value: ['substack.com', 'mail.substack.com', 'mail.beehiiv.com'] },
        ],
      },
      {
        id: 'calendar',
        name: 'Calendar',
        rules: [
          { type: 'sender-email-in', value: ['calendar-notification@google.com', 'calendar-noreply@google.com'] },
          { type: 'sender-domain-ends', value: 'lu.ma' },
          { type: 'sender-domain-ends', value: 'luma-mail.com' },
          { type: 'subject-regex-any', value: ['^invitation:', '^updated invitation:', '^canceled event:'] },
        ],
      },
      {
        id: 'auth-codes',
        name: 'Auth Codes',
        rules: [
          { type: 'subject-regex-any', value: [
            'verification code', 'one[- ]time (code|password|passcode)', '\\botp\\b',
            'sign[- ]in code', 'magic link', 'your code is',
          ]},
        ],
      },
      {
        id: 'marketing',
        name: 'Marketing',
        rules: [
          { type: 'has-header', value: 'List-Unsubscribe' },
          { type: 'sender-domain-in', value: [
            'mailchimp.com', 'sendgrid.net', 'hubspot.com', 'klaviyo.com',
          ]},
        ],
      },
      {
        id: 'cold-outreach',
        name: 'Cold Outreach',
        rules: [], // anything unmatched lands here (fallback)
      },
    ],
    updatedAt: Date.now(),
  };
}

// ─── Rhea's legacy template (exact current hardcoded behavior) ─────────────

export function legacyRheaConfig() {
  return {
    buckets: [
      {
        id: 'starred',
        name: 'Starred',
        crossCutting: true,
        rules: [{ type: 'is-starred' }],
      },
      {
        id: 'calendar',
        name: 'Calendar',
        rules: [
          { type: 'sender-email-in', value: ['calendar-notification@google.com', 'calendar-noreply@google.com'] },
          { type: 'sender-domain-ends', value: 'lu.ma' },
          { type: 'sender-domain-ends', value: 'luma.com' },
          { type: 'sender-domain-ends', value: 'luma-mail.com' },
          { type: 'sender-domain-ends', value: 'fireflies.ai' },
          { type: 'subject-regex-any', value: [
            '^invitation:', '^updated invitation:', '^canceled event:',
            '^cancelled event:', '^declined:', '^accepted:', '^tentative:', '^rescheduled:',
            '\\bmeeting\\b.*\\b(invite|invitation|rescheduled|cancelled|canceled)',
            '\\binvitation to\\b',
          ]},
        ],
        subBuckets: [
          {
            id: 'cal-google',
            name: 'Google Calendar',
            rules: [{ type: 'sender-email-in', value: ['calendar-notification@google.com', 'calendar-noreply@google.com'] }],
          },
          {
            id: 'cal-luma',
            name: 'Luma',
            rules: [
              { type: 'sender-domain-ends', value: 'lu.ma' },
              { type: 'sender-domain-ends', value: 'luma.com' },
              { type: 'sender-domain-ends', value: 'luma-mail.com' },
            ],
          },
          {
            id: 'cal-fireflies',
            name: 'Fireflies.ai',
            rules: [{ type: 'sender-domain-ends', value: 'fireflies.ai' }],
          },
          {
            id: 'cal-event-invites',
            name: 'Event Invites',
            rules: [{ type: 'subject-regex-any', value: [
              '^invitation:', '^updated invitation:', '^canceled event:',
              '\\binvitation to\\b',
            ]}],
          },
        ],
      },
      {
        id: 'hoovu',
        name: 'Hoovu',
        rules: [
          { type: 'any-address-contains', value: 'rosebazaar.in', excludeSelf: true },
          { type: 'sender-email-in', value: [
            'drive-shares-dm-noreply@google.com',
            'drive-shares-noreply@google.com',
            'docs-noreply@google.com',
            'forms-receipts-noreply@google.com',
            'comments-noreply@docs.google.com',
          ]},
          { type: 'subject-regex-any', value: [
            'shared (a|an|the) (document|spreadsheet|folder|file|presentation|form)',
            'invited you to (edit|view|comment)',
            'requesting access to',
          ]},
        ],
        subBuckets: [
          {
            id: 'hoovu-docs-shared',
            name: 'Documents Shared',
            rules: [
              { type: 'sender-email-in', value: [
                'drive-shares-dm-noreply@google.com',
                'drive-shares-noreply@google.com',
                'docs-noreply@google.com',
                'comments-noreply@docs.google.com',
              ]},
              { type: 'subject-regex-any', value: [
                'shared (a|an|the) (document|spreadsheet|folder|file|presentation|form)',
                'invited you to (edit|view|comment)',
                'requesting access to',
              ]},
            ],
          },
        ],
      },
      {
        id: 'real-convos',
        name: 'Real Convos',
        rules: [{ type: 'is-known-sender' }],
      },
      {
        id: 'brain-juice',
        name: 'Brain juice',
        rules: [
          { type: 'sender-domain-in', value: [
            'substack.com', 'mail.substack.com',
            'the-captable.com', 'oliverburkeman.com',
            'email.join1440.com', 'join1440.com',
            'map-india.org', 'mail.beehiiv.com',
          ]},
          { type: 'sender-email-in', value: ['wep-niti@gov.in'] },
        ],
      },
      {
        id: 'lighght',
        name: 'Lighght',
        rules: [{ type: 'subject-contains', value: 'lighght' }],
      },
      {
        id: 'stanford',
        name: 'Stanford',
        rules: [{ type: 'sender-domain-ends', value: 'stanford.edu' }],
      },
      {
        id: 'auth-codes',
        name: 'Auth Codes',
        rules: [
          { type: 'subject-regex-any', value: [
            'verification code', 'verify your', 'verify.*email', 'confirm your',
            'one[- ]time (code|password|passcode|pin)', '\\botp\\b',
            'sign[- ]in code', 'login code', 'log[- ]in code',
            '\\b2fa\\b', 'two[- ]factor', 'security code',
            'authentication code', 'access code', 'your code is',
            'is your.*code', 'passcode', 'magic link',
          ]},
        ],
      },
      {
        id: 'tech',
        name: 'Tech',
        rules: [
          { type: 'sender-domain-ends', value: 'github.com' },
          { type: 'sender-email-in', value: [
            'cloud-noreply@google.com', 'cloudplatform-noreply@google.com',
            'payments-noreply@google.com', 'billing-noreply@google.com',
            'invoice+statements@mail.anthropic.com',
          ]},
          { type: 'sender-domain-ends', value: 'godaddy.com' },
          { type: 'sender-domain-ends', value: 'delhivery.com' },
          { type: 'sender-domain-ends', value: 'anthropic.com' },
          { type: 'sender-or-name-contains-any', value: ['botosynthesis'] },
        ],
        subBuckets: [
          { id: 'tech-github',       name: 'GitHub',         rules: [{ type: 'sender-domain-ends', value: 'github.com' }] },
          { id: 'tech-google-bill',  name: 'Google Billing', rules: [{ type: 'sender-email-in',    value: ['cloud-noreply@google.com', 'cloudplatform-noreply@google.com', 'payments-noreply@google.com', 'billing-noreply@google.com'] }] },
          { id: 'tech-godaddy',      name: 'GoDaddy',        rules: [{ type: 'sender-domain-ends', value: 'godaddy.com' }] },
          { id: 'tech-delhivery',    name: 'Delhivery',      rules: [{ type: 'sender-domain-ends', value: 'delhivery.com' }] },
          { id: 'tech-anthropic',    name: 'Anthropic',      rules: [{ type: 'sender-domain-ends', value: 'anthropic.com' }] },
          { id: 'tech-botosyn',      name: 'Botosynthesis',  rules: [{ type: 'sender-or-name-contains-any', value: ['botosynthesis'] }] },
        ],
      },
      {
        id: 'banking',
        name: 'Banking',
        rules: [
          { type: 'sender-or-name-contains-any', value: [
            'hdfc', 'icici', 'sbi', 'axis bank', 'kotak', 'yes bank',
            'indusind', 'rbl bank', 'federal bank', 'canara bank', 'pnb',
            'bank of india', 'bank of baroda', 'union bank', 'idbi',
            'citi', 'hsbc', 'standard chartered', 'bajaj finserv',
            'state bank of india', 'idfc',
          ]},
        ],
      },
      {
        id: 'marketing',
        name: 'Marketing',
        rules: [
          { type: 'has-header', value: 'List-Unsubscribe' },
          { type: 'sender-domain-in', value: [
            'mailchimp.com', 'sendgrid.net', 'hubspotemail.net', 'hubspot.com',
            'klaviyo.com', 'constantcontact.com', 'campaign-archive.com',
            'mandrillapp.com', 'amazonses.com', 'mailgun.org', 'sendinblue.com',
            'brevo.com', 'mailjet.com', 'convertkit.com', 'drip.com',
            'intercom-mail.com', 'intercom.io', 'customer.io',
          ]},
        ],
      },
      {
        id: 'cold-outreach',
        name: 'Cold Outreach',
        rules: [], // fallback
      },
    ],
    updatedAt: Date.now(),
  };
}

// Given a user email, return the appropriate default config.
export function defaultConfigFor(userEmail) {
  if ((userEmail || '').toLowerCase() === 'rhea@rosebazaar.in') {
    return legacyRheaConfig();
  }
  return genericDefaultConfig();
}
