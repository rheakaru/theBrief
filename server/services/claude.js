const Anthropic = require('@anthropic-ai/sdk');

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY || '';
const MODEL = 'claude-sonnet-4-6';

const isPlaceholder = !ANTHROPIC_API_KEY ||
  ANTHROPIC_API_KEY === 'your-anthropic-api-key-here';

let client;
if (!isPlaceholder) {
  client = new Anthropic({ apiKey: ANTHROPIC_API_KEY });
}

// ─── Mock responses for dev mode ────────────────────────────────────────────

function mockLead(headline) {
  // Truncate headline to roughly 12 words as a simple mock
  const words = headline.split(' ').slice(0, 12).join(' ');
  return words.endsWith('.') ? words : `${words}.`;
}

function mockSummarise(title) {
  return {
    paragraph: `This story covers ${title}. Analysts say the situation is evolving rapidly. Key stakeholders are monitoring developments closely as events unfold.`,
    chips: [
      {
        key: 'mock-concept-1',
        label: 'Stakeholder',
        short: 'A party with an interest in an outcome.',
        long: 'Stakeholders are individuals, groups, or organisations with a direct or indirect interest in a decision or project. They can be internal (employees) or external (customers, regulators).',
      },
      {
        key: 'mock-concept-2',
        label: 'Policy',
        short: 'A set of rules guiding decisions and actions.',
        long: 'Policy refers to a deliberate system of principles adopted by a governmental body or organisation to guide decisions and achieve rational outcomes. Policies are implemented through laws, regulations, or internal guidelines.',
      },
    ],
    raw: `This story covers ${title}. <chip key="mock-concept-1" short="A party with an interest in an outcome." long="Stakeholders are individuals, groups, or organisations with a direct or indirect interest in a decision or project.">Stakeholder</chip>s say the situation is evolving rapidly. Key <chip key="mock-concept-2" short="A set of rules guiding decisions and actions." long="Policy refers to a deliberate system of principles adopted by a governmental body or organisation to guide decisions and achieve rational outcomes.">Policy</chip> watchers are monitoring developments.`,
  };
}

// ─── Chip parser ─────────────────────────────────────────────────────────────

/**
 * Parse <chip ...> tags from Claude output.
 * Returns { paragraph, chips, raw }.
 *
 * @param {string} raw - Raw Claude output containing <chip> tags
 * @returns {{ paragraph: string, chips: Array, raw: string }}
 */
function parseChips(raw) {
  const chips = [];

  // Use "([^"]*)" for each attribute value so that > inside a value doesn't
  // terminate the tag match early (the old [^>]+ pattern caused this bug).
  const chipRegex = /<chip\s+((?:[\w-]+=(?:"[^"]*"|'[^']*')\s*)+)>([^<]+)<\/chip>/g;

  function attr(attrStr, name) {
    const m = attrStr.match(new RegExp(`${name}="([^"]*)"`));
    if (!m) return '';
    return m[1].replace(/\\'/g, '\u2019').replace(/\\"/g, '"');
  }

  let match;
  while ((match = chipRegex.exec(raw)) !== null) {
    const attrStr = match[1];
    const label = match[2].trim();
    chips.push({
      key: attr(attrStr, 'key') || label.toLowerCase().replace(/\s+/g, '-'),
      label,
      type: attr(attrStr, 'type') || 'concept',
      short: attr(attrStr, 'short'),
      long: attr(attrStr, 'long'),
    });
  }

  // Strip chip tags, keeping only the inner label text.
  // Same attribute-aware pattern used so malformed tags don't leave "> artifacts.
  const paragraph = raw
    .replace(/<chip\s+(?:[\w-]+=(?:"[^"]*"|'[^']*')\s*)+>([^<]+)<\/chip>/g, '$1')
    .replace(/<chip\b(?:"[^"]*"|'[^']*'|[^>])*>/g, '')
    .replace(/<\/chip>/g, '')
    .replace(/"\s*>/g, ' ')   // catch any leftover "> remnants from malformed tags
    .replace(/<[^>]+>/g, '')  // strip any non-chip XML/HTML tags that leaked from article content (e.g. </chunk>)
    .replace(/\\'/g, '\u2019') // unescape \' → ' (Claude over-escaping apostrophes)
    .replace(/\\"/g, '"')      // unescape \" → "
    .replace(/\s{2,}/g, ' ')  // collapse double spaces that cleanup may introduce
    .trim();

  return { paragraph, chips, raw };
}

// ─── Exported functions ───────────────────────────────────────────────────────

/**
 * Rewrite a headline as a short, active-voice declarative sentence.
 *
 * @param {string} headline
 * @returns {Promise<string>}
 */
async function rewriteLead(headline) {
  if (isPlaceholder) {
    console.log('[DEV MODE] Claude API key not set — returning mock lead');
    return mockLead(headline);
  }

  const message = await client.messages.create({
    model: MODEL,
    max_tokens: 64,
    messages: [
      {
        role: 'user',
        content: `Rewrite this headline as one plain declarative sentence, maximum 12 words, active voice, no subordinate clauses.\n\nRules:\n- Output the sentence and absolutely nothing else\n- No commentary, no corrections, no dashes, no meta-text\n- If the headline is unclear, do your best with what is given\n\nHeadline: ${headline}`,
      },
    ],
  });

  // Strip any self-correction artifacts Claude sometimes adds
  // e.g. "Sentence. --- Let me redo this: Better sentence."
  // Keep only the first complete sentence before any such marker.
  let lead = message.content[0].text.trim();
  const correctionMarker = /\s*[-—]+\s*(let me|here'?s|actually|correction|note:|wait)/i;
  const markerMatch = lead.match(correctionMarker);
  if (markerMatch) {
    // Use whatever comes after the last marker (the intended final version)
    lead = lead.slice(markerMatch.index + markerMatch[0].length).trim();
  }
  // Strip any remaining leading/trailing dashes or whitespace
  lead = lead.replace(/^[-—\s]+/, '').replace(/[-—\s]+$/, '').trim();
  return lead;
}

/**
 * Pick the best `n` stories from a pool using Claude (Haiku for speed).
 * Returns an array of indices into `articles`, ordered by importance.
 *
 * @param {Array<{title, description, content}>} articles
 * @param {number} n - how many to select
 * @returns {Promise<number[]>}
 */
async function selectStories(articles, n = 5) {
  if (isPlaceholder || articles.length <= n) {
    return articles.map((_, i) => i).slice(0, n);
  }

  const list = articles.map((a, i) =>
    `${i}. ${a.title}${a.description ? ' — ' + a.description.slice(0, 120) : ''}`
  ).join('\n');

  const prompt = `You are a senior news editor. Below are ${articles.length} articles from the last 24 hours. Select the ${n} most newsworthy and significant stories — prioritise major developments, broad societal/political/economic impact, and stories that will matter beyond today.

Deprioritise: opinion pieces, listicles, and minor local incidents unless they have wide significance.

EXCLUDE entirely: stories that are primarily about private, unnamed individuals and their personal disputes or misconduct — e.g. "cop demands sex from victim", "auto driver fights engineer over fare", "man arrested for theft". These are not newsworthy at scale. Keep stories about public figures, politicians, institutions, corporations, governments, or systemic issues. A story about police brutality as a systemic issue is fine; a story about one cop's misconduct is not.

Return ONLY a JSON array of ${n} zero-based indices ordered by importance (most important first). No explanation, no markdown, just the array. Example: [3,0,7,2,5]

Articles:
${list}`;

  try {
    const message = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 64,
      messages: [{ role: 'user', content: prompt }],
    });
    const text = message.content[0].text.trim().replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
    const indices = JSON.parse(text);
    if (Array.isArray(indices)) {
      // Validate and clamp to valid range
      return indices.filter(i => Number.isInteger(i) && i >= 0 && i < articles.length).slice(0, n);
    }
  } catch (err) {
    console.error('selectStories error:', err.message);
  }
  // Fallback: first n
  return articles.map((_, i) => i).slice(0, n);
}

/**
 * Summarise a news story and identify key concepts as chip tags.
 *
 * @param {string} title
 * @param {string} description
 * @param {string} [content] - optional truncated article body for richer context
 * @returns {Promise<{ paragraph: string, chips: Array<{key,label,short,long}>, raw: string }>}
 */
async function summariseStory(title, description, content) {
  if (isPlaceholder) {
    console.log('[DEV MODE] Claude API key not set — returning mock summary');
    return mockSummarise(title);
  }

  // Build story input — use content body if meaningfully longer than description
  const bodyText = content && content.length > (description || '').length + 50
    ? content
    : description || '';

  const message = await client.messages.create({
    model: MODEL,
    max_tokens: 1000,
    messages: [
      {
        role: 'user',
        content: `Write a 2-3 sentence summary of this news story for an intelligent adult.

As you write, wrap proper nouns — people's names, cities, and organisations — as inline chips using this exact format:
<chip key="kebab-slug" type="TYPE" short="1-sentence who or what this is" long="2-3 sentence deeper explanation">Exact Name</chip>

TYPE must be exactly one of: person, place, org

Critical rules:
- The chip tag must wrap the name exactly where it appears in the sentence — NOT appended at the end
- Do NOT use double-quote characters inside short= or long= values — use apostrophes instead
- key must be lowercase kebab-case of the name (e.g. narendra-modi, world-trade-organisation)
- Do NOT create chips for countries (e.g. India, United States, China, Iran) — write them as plain text
- Do NOT create a chip for Donald Trump — write his name as plain text
- Do chip cities, specific organisations, companies, and less widely known people

Output only the summary with inline chips. No preamble, no lists, no extra text.

Story: ${title}. ${bodyText}`,
      },
    ],
  });

  const raw = message.content[0].text.trim();
  return parseChips(raw);
}

/**
 * Answer a reader's question about a news story.
 *
 * @param {string} lead            - Rewritten headline sentence
 * @param {string} para            - Summary paragraph
 * @param {string[]} conceptList   - Labels of concepts the reader has learned today
 * @param {Array<{content,answer}>} qaHistory - Prior Q&A for this story
 * @param {string} question        - The reader's question
 * @returns {Promise<string>}
 */
async function answerQuestion(lead, para, conceptList, qaHistory, question) {
  if (isPlaceholder) {
    console.log('[DEV MODE] Claude API key not set — returning mock answer');
    return `That's a great question about "${question}". Based on the story, the situation involves several important factors that analysts are watching closely. The key takeaway is that this will likely have meaningful downstream effects.`;
  }

  const priorQA = qaHistory.length
    ? qaHistory.map((qa) => `Q: ${qa.content}\nA: ${qa.answer}`).join('\n\n')
    : 'None';

  const conceptSummary = conceptList.length ? conceptList.join(', ') : 'None';

  const prompt = `You are answering reader questions about a news brief.

Story: "${lead} ${para}"
Reader has learned today: ${conceptSummary}
Prior Q&A on this story: ${priorQA}

Question: "${question}"

First decide: is this question genuinely related to this story or the topic it covers — the events, people, places, organisations, background context, or broader implications involved?

If it is NOT related (e.g. asking about completely unrelated topics, requesting tasks, off-topic questions), respond with exactly this single word and nothing else:
NOT_RELATED

If it IS related, answer in 2-3 sentences. If the answer isn't fully in the story summary, draw on your broader knowledge of this topic to give a specific, helpful answer. Build on what the reader already knows if relevant. No preamble.`;

  const message = await client.messages.create({
    model: MODEL,
    max_tokens: 256,
    messages: [{ role: 'user', content: prompt }],
  });

  return message.content[0].text.trim();
}

/**
 * Generate a concept explanation on demand (when not already cached from chips).
 *
 * @param {string} label - Human-readable concept name
 * @returns {Promise<{ short: string, long: string }>}
 */
async function explainConcept(label) {
  if (isPlaceholder) {
    console.log('[DEV MODE] Claude API key not set — returning mock explanation');
    return {
      short: `${label} is an important concept relevant to this news story.`,
      long: `${label} refers to a significant idea or entity that plays a role in current events. Understanding it helps readers grasp the broader context of the stories they read. It has both historical roots and contemporary relevance. Experts continue to debate its implications for society and policy.`,
    };
  }

  const message = await client.messages.create({
    model: MODEL,
    max_tokens: 256,
    messages: [
      {
        role: 'user',
        content: `Explain "${label}" in 1-2 sentences for an intelligent adult with no specialist knowledge. Then give a fuller 3-5 sentence explanation. Return JSON only: {"short": "...", "long": "..."}`,
      },
    ],
  });

  const text = message.content[0].text.trim();

  // Strip markdown code fences if present
  const jsonText = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
  const parsed = JSON.parse(jsonText);
  return { short: parsed.short, long: parsed.long };
}

/**
 * Generate a smart news search query for following an ongoing story.
 * Claude identifies the broader situation (conflict, negotiation, crisis) rather
 * than just keywords from the specific incident.
 *
 * @param {string} lead
 * @param {string} paragraph
 * @returns {Promise<string>} - search query string
 */
async function generateFollowQuery(lead, paragraph) {
  if (isPlaceholder) return lead.split(' ').slice(0, 4).join(' ');

  const message = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 48,
    messages: [{
      role: 'user',
      content: `A reader is following this news story:
"${lead}. ${paragraph}"

Generate a short news search query (4-7 words) that will find the LATEST UPDATES on the broader ongoing situation this story is part of — not this specific incident, but the underlying conflict, crisis, or developing story. Focus on the key actors and core issue.

Examples:
- Story about Iran striking a vessel near UAE → query: "Iran US Israel Middle East tensions"
- Story about Trump tariffs on China → query: "US China trade war tariffs"
- Story about RBI rate decision → query: "RBI India interest rates monetary policy"

Return only the search query. No quotes, no explanation.`,
    }],
  });

  return message.content[0].text.trim().replace(/^["']|["']$/g, '');
}

/**
 * Convert a user's free-text story description into a smart news search query.
 *
 * @param {string} userText - What the user typed, e.g. "Gaza ceasefire talks"
 * @returns {Promise<string>}
 */
async function queryFromUserIntent(userText) {
  if (isPlaceholder) return userText.split(' ').slice(0, 5).join(' ');

  const message = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 48,
    messages: [{
      role: 'user',
      content: `A user wants to follow a news story. They described it as:
"${userText}"

Generate a short news search query (4-7 words) that will find current articles about this topic. Focus on the key actors and core issue.

Return only the search query. No quotes, no explanation.`,
    }],
  });

  return message.content[0].text.trim().replace(/^["']|["']$/g, '');
}

// ─── Suggest emails the user should send ────────────────────────────────────

async function suggestEmails(userData) {
  const {
    email,
    aboutMe = '',
    location,
    interests = [],
    learnedConcepts = [],
    followedStories = [],
    storyNotes = [],
  } = userData;

  // Dev-mode mock
  if (isPlaceholder) {
    return {
      insights: [
        'You recently explored Lighght and its approach to light-based art.',
        'You follow multiple AI policy stories.',
        `You're based in ${location || 'somewhere interesting'}.`,
      ],
      suggestions: [
        {
          recipient: 'alice@example.com',
          recipientContext: 'Author working on a book related to your interests',
          subject: 'Loved your recent work',
          body: "Hi Alice,\n\nI came across your essay and it deeply resonated with a project I've been working on. Would love to share notes sometime — let me know if you'd be open to a short call.\n\nBest,",
        },
      ],
    };
  }

  const activityLines = [];
  if (aboutMe) {
    activityLines.push('=== ABOUT THIS PERSON (their own words) ===');
    activityLines.push(aboutMe);
    activityLines.push('=== END ABOUT ===');
    activityLines.push('');
  }
  if (location) activityLines.push(`Based in: ${location}`);
  if (interests.length) activityLines.push(`Interests: ${interests.join(', ')}`);
  if (learnedConcepts.length) {
    activityLines.push(`Recently learned about: ${learnedConcepts.slice(0, 10).map(c => c.label).join(', ')}`);
  }
  if (followedStories.length) {
    activityLines.push('Following stories:');
    followedStories.slice(0, 5).forEach(s => {
      if (s.lead) activityLines.push(`- ${s.lead}`);
    });
  }
  if (storyNotes.length) {
    activityLines.push('Personal notes on stories:');
    storyNotes.slice(0, 5).forEach(n => {
      if (n.text) activityLines.push(`- ${n.text}`);
    });
  }

  const activity = activityLines.join('\n');

  const prompt = `You are helping someone expand their professional network and intellectual reach by suggesting emails they should send. Below is what I know about this person from their activity in a news-reading app.

User activity:
${activity}

Your task:
1. Write 3-5 specific insights about this person's interests, themes, and what they're working on (start each with "You...")
2. Suggest exactly 3 specific emails this person should send. Each suggestion should be someone they could actually reach out to (an author, researcher, builder, or expert in their area of interest). For each:
   - Use real people when possible based on the user's stated interests. If you aren't sure of a specific person, describe the type of person they should look up (e.g., "the author of X" or "someone working on Y at Z lab").
   - Include a publicly-findable email if you know one with confidence; otherwise indicate "find publicly" or leave recipient as a description.
   - Write a warm, specific, short email (80-120 words) that references something real about the recipient's work and the sender's work.

Return ONLY valid JSON in this exact shape:
{
  "insights": ["string", "string", ...],
  "suggestions": [
    {
      "recipient": "name <email@example.com> or description",
      "recipientContext": "one-sentence context about who they are and why this person should email them",
      "subject": "email subject line",
      "body": "full email body with line breaks as \\n"
    }
  ]
}

No preamble. No markdown fences. Just the JSON.`;

  const message = await client.messages.create({
    model: MODEL,
    max_tokens: 2000,
    messages: [{ role: 'user', content: prompt }],
  });

  const raw = message.content[0].text.trim();
  // Strip markdown fences if Claude added any
  const cleaned = raw.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    console.error('Failed to parse Claude suggestions JSON:', err, raw);
    return { insights: [], suggestions: [], error: 'Could not parse AI response' };
  }
}

module.exports = { rewriteLead, summariseStory, selectStories, answerQuestion, explainConcept, generateFollowQuery, queryFromUserIntent, suggestEmails };
