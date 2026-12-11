/**
 * Explainable NLP retrieval engine for the Loopiaz Support Genie Chat Bot.
 * Combines TF-IDF vector weighting, cosine similarity, bigram matching,
 * bounded Damerau-Levenshtein spelling correction, category/context signals,
 * and per-intent Loopiaz workflow topics with navigation/ticket actions.
 */
import preprocessedFaq from './chatbot_faq.preprocessed.json' with { type: 'json' };
import { DEPARTMENTS } from './mockData.js';
import {
  AMBIGUOUS_QUERIES,
  ENTITY_TOKENS,
  GENERIC_TOKENS,
  LEMMA_MAP,
  MAX_QUERY_CHARS,
  MAX_QUERY_TOKENS,
  SYNONYM_MAP,
  buildBigrams,
  buildTfIdfVector,
  computeIdfMap,
  correctTypo,
  cosineSimilarity,
  enforceConciseReply,
  getWebsiteContextHints,
  inferQueryCategories,
  normalizeForExactMatch,
  tokenize,
} from './nlpEngine.js';

export const QUICK_PROMPTS = [
  'Create my free page',
  'Find film crew',
  'Casting calls',
  'Pricing & plans',
  'Login / OTP help',
  'Raise a support ticket',
];

export const MIN_FAQ_THRESHOLD = 0.36;
export const MIN_TOPIC_THRESHOLD = 0.36;
/**
 * Each content word the bot does not recognise (or had to spell-correct, at half weight)
 * raises the score a match must reach by this amount. This stops domain-adjacent but
 * unsupported questions (e.g. "refund", "cheque", "plumber") from borrowing an answer
 * because they happen to share a word like "plan" or "hire".
 */
export const UNKNOWN_WORD_THRESHOLD_STEP = 0.17;
export const CORRECTION_THRESHOLD_STEP = 0.04;
export const MAX_UNKNOWN_WORD_STEPS = 3;
/** A question whose only content words all appear in one FAQ question, and one is rare, gets this floor. */
const RARE_TERM_IDF = 3.5;
const RARE_TERM_FLOOR = 0.45;

// Tokens of the 24 real department names shown on the site (src/data/mockData.js).
const DEPARTMENT_TOKENS = Array.from(
  new Set(DEPARTMENTS.flatMap((d) => tokenize(d.name)))
);

const GREETING_WORDS = new Set([
  'hi', 'hello', 'hey', 'hola', 'namaste', 'greetings',
  'thanks', 'thank', 'bye', 'goodbye',
]);

const GREETING_PHRASES = new Set([
  'hi', 'hello', 'hey', 'hola', 'namaste',
  'good morning', 'good afternoon', 'good evening',
  'thanks', 'thank you', 'thanks a lot', 'bye', 'goodbye',
]);

/**
 * Navigation or support-ticket action chips attached to specific FAQ IDs
 * so FAQ answers retain Loopiaz's helpful one-click workflow actions.
 */
const FAQ_ACTIONS_BY_ID = {
  '5': [{ type: 'navigate', tab: 'discover', label: 'Browse Discover' }],
  '10': [{ type: 'ticket', label: 'Technical Support', category: 'Technical Problems' }],
  '11': [{ type: 'navigate', tab: 'pricing', label: 'Compare Plans' }],
  '18': [
    { type: 'navigate', tab: 'studio', label: 'Open My Studio' },
    { type: 'navigate', tab: 'workspace', label: 'Production Workspace' },
  ],
  '28': [
    { type: 'navigate', tab: 'discover', label: 'Browse Discover' },
    { type: 'navigate', tab: 'find-crew', label: 'Find Crew' },
  ],
  '29': [
    { type: 'navigate', tab: 'discover', label: 'Browse Discover' },
    { type: 'navigate', tab: 'find-crew', label: 'Find Crew' },
  ],
  '30': [{ type: 'navigate', tab: 'privacy-settings', label: 'Privacy Settings' }],
  '31': [{ type: 'navigate', tab: 'signin', label: 'Go to Sign In', guestOnly: true }],
  '32': [{ type: 'join', label: 'Create Free Page' }],
  '33': [
    { type: 'navigate', tab: 'signin', label: 'Go to Sign In', guestOnly: true },
    { type: 'ticket', label: 'Login / OTP Ticket', category: 'Login Problems' },
  ],
  '34': [{ type: 'navigate', tab: 'studio', label: 'Open My Studio' }],
  '37': [{ type: 'ticket', label: 'Technical Support', category: 'Technical Problems' }],
  '38': [{ type: 'ticket', label: 'Technical Support', category: 'Technical Problems' }],
  '43': [{ type: 'ticket', label: 'Technical Support', category: 'Technical Problems' }],
  '49': [{ type: 'ticket', label: 'Open Support Ticket', category: 'General Enquiries' }],
  '50': [{ type: 'ticket', label: 'Open Support Ticket', category: 'Technical Problems' }],
};

/**
 * Loopiaz domain topics for film-platform workflows and quick prompts.
 * Each topic is indexed per intent phrase using TF-IDF + cosine similarity
 * so short focused queries (e.g. "Find a cinematographer") match cleanly
 * without being diluted by unrelated craft keywords.
 */
export const BOT_TOPICS = [
  {
    id: 'ticket',
    category: 'General Enquiries',
    phrases: [
      'raise a support ticket',
      'open support ticket',
      'contact support team',
      'talk to human agent',
      'submit a complaint or bug report',
    ],
    domainTokens: ['ticket', 'agent', 'human', 'contact', 'complaint', 'helpdesk'],
    reply:
      'Switch to the Support Ticket tab to message our team and attach a screenshot or PDF (up to 10 MB).',
    actions: [{ type: 'ticket', label: 'Open Support Ticket', category: 'General Enquiries' }],
  },
  {
    id: 'free-page',
    category: 'Profile Issues',
    phrases: [
      'create my free page',
      'build a free portfolio page',
      'add my showreel and gallery photos',
      'set up my studio profile',
      'join loopiaz free portfolio',
      'become a loopiaz member',
    ],
    domainTokens: ['freepage', 'portfolio', 'showreel', 'studio', 'gallery', 'credit', 'join', 'member'],
    reply:
      'Every Loopiaz member gets a free public portfolio page (₹0 forever, no card required). Manage your showreel, gallery, and briefs in My studio.',
    actions: [
      { type: 'join', label: 'Create Free Page' },
      { type: 'navigate', tab: 'studio', label: 'Open My Studio' },
    ],
  },
  {
    id: 'crew',
    category: 'General Enquiries',
    phrases: [
      'find film crew',
      'hire film crew or talent',
      'find a cinematographer',
      'hire a director actor editor sound colorist gaffer',
      'browse 24 filmmaking departments and crafts',
      'see crew member profiles',
      'find people by craft or city',
    ],
    domainTokens: [
      'crew', 'hire', 'department', 'craft', 'director', 'cinematographer',
      'actor', 'editor', 'sound', 'colorist', 'writer', 'producer', 'gaffer',
      'vfx', 'animator', 'composer', 'choreographer', 'photographer', 'stunt', '24', 'talent',
      ...DEPARTMENT_TOKENS,
    ],
    reply:
      'Loopiaz connects crew across 24 filmmaking departments. Filter by craft, city, and spoken language on Discover or Find crew.',
    actions: [
      { type: 'navigate', tab: 'find-crew', label: 'Find Crew' },
      { type: 'navigate', tab: 'discover', label: 'Browse Discover' },
    ],
  },
  {
    id: 'casting',
    category: 'General Enquiries',
    phrases: [
      'casting calls',
      'browse auditions and open roles',
      'post a casting call',
      'apply to casting jobs and crew briefs',
      'track my casting applications',
    ],
    domainTokens: ['casting', 'audition', 'job', 'role', 'apply', 'brief'],
    reply:
      'Browse active auditions and crew openings on Casting. Sign in to apply, track applications, or post new casting calls.',
    actions: [{ type: 'navigate', tab: 'casting', label: 'View Casting Calls' }],
  },
  {
    id: 'pricing',
    category: 'Payment Issues',
    phrases: [
      'pricing and plans',
      'compare loopiaz plans',
      'how much does creator pro cost',
      'production workspace and setup service pricing',
      'razorpay payment billing subscription upgrade',
      'free plan',
      'what does each plan include',
      'production workspace cost',
      'creator pro cost',
      'setup service price',
    ],
    domainTokens: ['plan', 'payment', 'razorpay', 'pro', 'upgrade'],
    reply:
      'Free Page is ₹0 forever. Creator Pro starts at ₹99/mo, Setup service is ₹999 one-time, and Production Workspace starts at ₹2,999/mo.',
    actions: [
      { type: 'navigate', tab: 'pricing', label: 'Compare Plans' },
      { type: 'ticket', label: 'Payment Support', category: 'Payment Issues' },
    ],
  },
  {
    id: 'auth',
    category: 'OTP Verification Issues',
    phrases: [
      'login and otp help',
      'otp verification sms not arriving',
      'sign in with mobile otp or email',
      'twilio otp verification problem',
      'account locked login help',
      'can not login to my account',
    ],
    domainTokens: ['otp', 'twilio', 'sms', 'verify'],
    reply:
      'Sign in using email and password or mobile OTP on the Sign In page. If an OTP is delayed or login fails, open a Login or OTP ticket.',
    actions: [
      { type: 'navigate', tab: 'signin', label: 'Go to Sign In', guestOnly: true },
      { type: 'ticket', label: 'Login / OTP Ticket', category: 'OTP Verification Issues' },
    ],
  },
  {
    id: 'films-workspace',
    category: 'General Enquiries',
    phrases: [
      'explore filmiaz cinema legends',
      'browse community films or add a film',
      'production workspace projects film credits and briefs',
      'workspace plan for production teams',
    ],
    domainTokens: ['film', 'filmiaz', 'workspace', 'project'],
    reply:
      'Explore cinema legends on Filmiaz, browse or add titles on Films, and manage projects, film credits, and briefs in Production Workspace.',
    actions: [
      { type: 'navigate', tab: 'filmiaz', label: 'Explore Filmiaz' },
      { type: 'navigate', tab: 'films', label: 'Browse Films' },
      { type: 'navigate', tab: 'workspace', label: 'Production Workspace' },
    ],
  },
  {
    id: 'privacy',
    category: 'Account Issues',
    phrases: [
      'privacy policy and consent settings',
      'export my personal data',
      'delete or close my account',
      'user rights terms and data security',
    ],
    domainTokens: ['privacy', 'consent', 'gdpr', 'policy', 'terms', 'export'],
    reply:
      'Review policies, update consent choices, export personal data, or request account deletion anytime in Privacy Settings.',
    actions: [
      { type: 'navigate', tab: 'privacy-settings', label: 'Privacy Settings' },
      { type: 'navigate', tab: 'privacy-policy', label: 'Privacy Policy' },
    ],
  },
];

// Build FAQ runtime index from preprocessed JSON
const FAQ_IDF = preprocessedFaq.idf || {};
const ANSWER_IDF = preprocessedFaq.answerIdf || {};
const DEFAULT_OOV_IDF = preprocessedFaq.defaultOovIdf || 4.9;

export const FAQ_ENTRIES = (preprocessedFaq.entries || []).map((entry) => ({
  ...entry,
  tokenSet: new Set(entry.tokens || []),
  categoryTokenSet: new Set(entry.categoryTokens || []),
  answerTokenSet: new Set(entry.answerTokens || []),
  bigramSet: new Set(entry.bigrams || []),
}));

// Build per-phrase Topic TF-IDF index using the exact same NLP tokenizer & TF-IDF math
const ALL_TOPIC_PHRASE_MAPS = [];
const TOPIC_PHRASE_META = [];

for (const topic of BOT_TOPICS) {
  const topicTokenSet = new Set(topic.domainTokens);
  for (const phrase of topic.phrases) {
    const toks = tokenize(phrase);
    const bgs = buildBigrams(toks);
    const terms = {};
    for (const t of toks) {
      terms[t] = (terms[t] || 0) + 1.0;
      topicTokenSet.add(t);
    }
    for (const bg of bgs) {
      terms[bg] = (terms[bg] || 0) + 0.65;
    }
    ALL_TOPIC_PHRASE_MAPS.push(terms);
    TOPIC_PHRASE_META.push({ topicId: topic.id, terms, tokenSet: new Set(toks) });
  }
  // Dedicated short intent document for craft/domain entity terms
  for (const dt of topic.domainTokens) {
    const terms = { [dt]: 1.0 };
    ALL_TOPIC_PHRASE_MAPS.push(terms);
    TOPIC_PHRASE_META.push({ topicId: topic.id, terms, tokenSet: new Set([dt]), isEntityDoc: true });
  }
  topic._allTokenSet = topicTokenSet;
}

const TOPIC_IDF = computeIdfMap(ALL_TOPIC_PHRASE_MAPS);
const TOPIC_OOV_IDF = Number((Math.log(ALL_TOPIC_PHRASE_MAPS.length + 1) + 1.0).toFixed(4));

const INDEXED_TOPICS = BOT_TOPICS.map((topic) => {
  const phraseVectors = TOPIC_PHRASE_META
    .filter((m) => m.topicId === topic.id)
    .map((m) => ({
      vector: buildTfIdfVector(m.terms, TOPIC_IDF, TOPIC_OOV_IDF),
      tokenSet: m.tokenSet,
      isEntityDoc: Boolean(m.isEntityDoc),
    }));

  return {
    ...topic,
    tokenSet: topic._allTokenSet,
    domainTokenSet: new Set(topic.domainTokens),
    phraseVectors,
  };
});

// Unified known vocabulary (FAQ lemmas + Topic lemmas + synonym keys + inflected surface forms)
const KNOWN_VOCAB_SET = new Set();
const TYPO_LOOKUP_SET = new Set();

for (const entry of FAQ_ENTRIES) {
  for (const t of entry.tokens || []) {
    KNOWN_VOCAB_SET.add(t);
    TYPO_LOOKUP_SET.add(t);
  }
  for (const t of entry.categoryTokens || []) {
    KNOWN_VOCAB_SET.add(t);
    TYPO_LOOKUP_SET.add(t);
  }
}
for (const topic of INDEXED_TOPICS) {
  for (const t of topic.tokenSet) {
    KNOWN_VOCAB_SET.add(t);
    TYPO_LOOKUP_SET.add(t);
  }
}
for (const key of Object.keys(SYNONYM_MAP)) {
  KNOWN_VOCAB_SET.add(key);
  TYPO_LOOKUP_SET.add(key);
}
for (const [surface, lemma] of Object.entries(LEMMA_MAP)) {
  if (KNOWN_VOCAB_SET.has(lemma)) {
    TYPO_LOOKUP_SET.add(surface);
  }
}
const TYPO_LOOKUP_ARRAY = Array.from(TYPO_LOOKUP_SET);

// Strong Loopiaz workflow domain terms that signal a Loopiaz topic preference
const STRONG_WORKFLOW_TOKENS = new Set([
  'freepage', 'portfolio', 'showreel', 'studio', 'gallery',
  'crew', 'hire', 'cinematographer', 'director', 'actor', 'editor',
  'sound', 'colorist', 'gaffer', 'vfx', 'composer', 'stunt', 'craft', 'department', '24',
  'casting', 'audition', 'job', 'brief',
  'plan', 'payment', 'razorpay', 'pro', 'upgrade',
  'otp', 'twilio', 'sms',
  'film', 'filmiaz', 'workspace', 'shortlist', 'teammate',
  'privacy', 'consent', 'gdpr', 'policy', 'terms',
  'ticket', 'agent', 'human', 'helpdesk',
]);

/**
 * Full query analysis: exact tokens, bounded typo corrections, bigrams,
 * weighted synonym expansion, TF-IDF query vectors, and category hints.
 */
export function analyzeQuery(rawText) {
  // Bound the work done per query (also enforced by maxLength on the chat input).
  const text = String(rawText || '').slice(0, MAX_QUERY_CHARS);
  const cleaned = normalizeForExactMatch(text);
  const rawTokens = cleaned ? cleaned.split(' ') : [];
  const baseTokens = tokenize(text).slice(0, MAX_QUERY_TOKENS);

  const resolvedTokens = [];
  const corrections = [];
  const entities = [];
  const unknownTerms = [];
  const tokenWeights = {};

  for (const tok of baseTokens) {
    if (ENTITY_TOKENS.has(tok)) {
      // City / language names: meaningful filters but no retrieval signal. Neutral.
      entities.push(tok);
      continue;
    }
    if (KNOWN_VOCAB_SET.has(tok)) {
      resolvedTokens.push(tok);
      tokenWeights[tok] = Math.max(tokenWeights[tok] || 0, 1.0);
    } else {
      const fix = correctTypo(tok, TYPO_LOOKUP_ARRAY, KNOWN_VOCAB_SET);
      if (fix) {
        resolvedTokens.push(fix.to);
        corrections.push(fix);
        const w = fix.distance === 1 ? 0.92 : 0.82;
        tokenWeights[fix.to] = Math.max(tokenWeights[fix.to] || 0, w);
      } else {
        resolvedTokens.push(tok);
        tokenWeights[tok] = Math.max(tokenWeights[tok] || 0, 1.0);
        if (/^[a-z]{3,}$/.test(tok) && !GENERIC_TOKENS.has(tok)) {
          unknownTerms.push(tok);
        }
      }
    }
  }

  // Explainable confidence requirement: every unrecognised content word (and, at small
  // weight, each spelling correction) raises the score a match must reach.
  const boundedUnknown = Math.min(MAX_UNKNOWN_WORD_STEPS, unknownTerms.length);
  const boundedCorrections = Math.min(MAX_UNKNOWN_WORD_STEPS, corrections.length);
  const requiredScore = Number(
    (
      MIN_FAQ_THRESHOLD +
      UNKNOWN_WORD_THRESHOLD_STEP * boundedUnknown +
      CORRECTION_THRESHOLD_STEP * boundedCorrections
    ).toFixed(4)
  );

  const bigrams = buildBigrams(resolvedTokens);

  const faqQueryTerms = { ...tokenWeights };
  const answerQueryTerms = { ...tokenWeights };
  const topicQueryTerms = { ...tokenWeights };

  for (const bg of bigrams) {
    faqQueryTerms[bg] = (faqQueryTerms[bg] || 0) + 0.65;
    topicQueryTerms[bg] = (topicQueryTerms[bg] || 0) + 0.65;
  }

  const expandedSynonyms = [];
  for (const tok of resolvedTokens) {
    const syns = SYNONYM_MAP[tok];
    if (!syns) continue;
    for (const syn of syns) {
      if (FAQ_IDF[syn] !== undefined && faqQueryTerms[syn] === undefined) {
        faqQueryTerms[syn] = 0.52;
        expandedSynonyms.push(syn);
      }
      if (ANSWER_IDF[syn] !== undefined && answerQueryTerms[syn] === undefined) {
        answerQueryTerms[syn] = 0.44;
      }
      if (TOPIC_IDF[syn] !== undefined && topicQueryTerms[syn] === undefined) {
        topicQueryTerms[syn] = 0.5;
      }
    }
  }

  return {
    cleaned,
    rawTokens,
    baseTokens,
    resolvedTokens,
    corrections,
    entities,
    unknownTerms,
    requiredScore,
    bigrams,
    expandedSynonyms: Array.from(new Set(expandedSynonyms)),
    faqQueryVector: buildTfIdfVector(faqQueryTerms, FAQ_IDF, DEFAULT_OOV_IDF),
    answerQueryVector: buildTfIdfVector(answerQueryTerms, ANSWER_IDF, DEFAULT_OOV_IDF),
    topicQueryVector: buildTfIdfVector(topicQueryTerms, TOPIC_IDF, TOPIC_OOV_IDF),
    inferredCategories: inferQueryCategories(resolvedTokens),
  };
}

/**
 * Backward-compatible helper returning normalized query tokens and bigrams.
 */
export function tokenizeQuery(rawText) {
  const analysis = analyzeQuery(rawText);
  return {
    rawTokens: analysis.rawTokens,
    filteredTokens: analysis.resolvedTokens,
    bigrams: analysis.bigrams,
    corrections: analysis.corrections,
  };
}

function isPureGreeting(cleaned, rawTokens, resolvedTokens) {
  if (!cleaned) return false;
  if (GREETING_PHRASES.has(cleaned)) return true;
  if (
    rawTokens.length <= 3 &&
    rawTokens.every(
      (t) =>
        GREETING_WORDS.has(t) ||
        t === 'there' ||
        t === 'loopiaz' ||
        t === 'bot' ||
        t === 'assistant' ||
        t === 'genie'
    )
  ) {
    return rawTokens.some((t) => GREETING_WORDS.has(t));
  }
  return resolvedTokens.length === 0 && rawTokens.some((t) => GREETING_WORDS.has(t));
}

function isAmbiguousQuery(cleaned, resolvedTokens) {
  if (!cleaned) return true;
  if (AMBIGUOUS_QUERIES.has(cleaned)) return true;
  if (
    resolvedTokens.length === 1 &&
    GENERIC_TOKENS.has(resolvedTokens[0]) &&
    !STRONG_WORKFLOW_TOKENS.has(resolvedTokens[0])
  ) {
    return true;
  }
  return false;
}

function countSpecificMatches(resolvedTokens, targetTokenSet, extraTargetSet = null) {
  const specificTokens = Array.from(new Set(resolvedTokens.filter((t) => !GENERIC_TOKENS.has(t))));
  if (specificTokens.length === 0) {
    return { specificCount: 0, matchedSpecific: 0, matchedTokens: [] };
  }

  const matchedTokens = [];
  let matchedSpecific = 0;

  for (const t of specificTokens) {
    if (targetTokenSet.has(t) || (extraTargetSet && extraTargetSet.has(t))) {
      matchedSpecific += 1;
      matchedTokens.push(t);
      continue;
    }
    const syns = SYNONYM_MAP[t] || [];
    if (syns.some((s) => !GENERIC_TOKENS.has(s) && targetTokenSet.has(s))) {
      matchedSpecific += 0.85;
      matchedTokens.push(t);
    }
  }

  return {
    specificCount: specificTokens.length,
    matchedSpecific,
    matchedTokens,
  };
}

function scoreFaqEntries(analysis, activeTab) {
  const { cleaned, resolvedTokens, faqQueryVector, answerQueryVector, inferredCategories } = analysis;
  if (!cleaned) return null;

  // Explicit FAQ lookup only when user writes "faq 12" or "question 12"
  const explicitNum = cleaned.match(/^(?:faq|question)\s*#?\s*(\d{1,2})$/);
  if (explicitNum) {
    const byId = FAQ_ENTRIES.find((e) => e.id === explicitNum[1]);
    if (byId) {
      return {
        entry: byId,
        score: 1.0,
        qCosine: 1.0,
        aCosine: 1.0,
        matchedTokens: byId.tokens,
        reason: 'explicit-id',
      };
    }
  }

  if (resolvedTokens.length === 0) return null;

  const websiteContext = getWebsiteContextHints(activeTab);
  const resolvedSet = new Set(resolvedTokens);
  let best = null;

  for (const entry of FAQ_ENTRIES) {
    if (entry.normalizedQuestion === cleaned) {
      return {
        entry,
        score: 1.0,
        qCosine: 1.0,
        aCosine: 1.0,
        matchedTokens: entry.tokens,
        reason: 'exact-question',
      };
    }

    const qCosine = cosineSimilarity(faqQueryVector, entry.questionVector);
    if (qCosine <= 0.05) continue;

    const aCosine = cosineSimilarity(answerQueryVector, entry.answerVector);

    const { specificCount, matchedSpecific, matchedTokens } = countSpecificMatches(
      resolvedTokens,
      entry.tokenSet,
      entry.answerTokenSet
    );

    const allMatched = Array.from(
      new Set([
        ...matchedTokens,
        ...resolvedTokens.filter((t) => entry.tokenSet.has(t)),
      ])
    );

    let score = qCosine * 0.84 + aCosine * 0.16;

    // Gentle category & website context alignment when base match is already meaningful
    if (qCosine >= 0.2 && inferredCategories.has(entry.category)) {
      score += 0.05;
    }
    if (qCosine >= 0.24 && websiteContext.categories.includes(entry.category)) {
      score += 0.03;
    }

    // Tight token-level question equivalence bonus
    const faqTokensInQuery = entry.tokens.filter((t) => resolvedSet.has(t)).length;
    if (
      entry.tokens.length >= 2 &&
      faqTokensInQuery === entry.tokens.length &&
      resolvedTokens.length <= entry.tokens.length + 2
    ) {
      score = Math.max(score, 0.88);
    }

    // Anti-false-positive guard: never match on generic words alone when specific words don't match
    if (specificCount > 0) {
      if (matchedSpecific === 0) {
        score *= 0.15;
      } else {
        const precision = matchedSpecific / specificCount;
        if (precision < 0.4) {
          score *= 0.48;
        } else if (precision < 0.65 && qCosine < 0.42) {
          score *= 0.8;
        }
      }
    }

    // Rare-term coverage floor: one or two content words, all present in this FAQ question,
    // at least one of them rare across the FAQ set (e.g. "browsers") -> a clear lexical match
    // even when generic words dilute the cosine. Never applied if any word was unknown/corrected.
    if (
      specificCount >= 1 &&
      specificCount <= 2 &&
      analysis.unknownTerms.length === 0 &&
      analysis.corrections.length === 0
    ) {
      const specificTokens = Array.from(new Set(resolvedTokens.filter((t) => !GENERIC_TOKENS.has(t))));
      const allInQuestion = specificTokens.every((t) => entry.tokenSet.has(t));
      const maxIdf = Math.max(0, ...specificTokens.map((t) => FAQ_IDF[t] || 0));
      if (allInQuestion && maxIdf >= RARE_TERM_IDF) {
        score = Math.max(score, RARE_TERM_FLOOR);
      }
    }

    score = Math.min(0.99, Number(score.toFixed(4)));

    if (!best || score > best.score) {
      best = {
        entry,
        score,
        qCosine: Number(qCosine.toFixed(4)),
        aCosine: Number(aCosine.toFixed(4)),
        matchedTokens: allMatched,
        reason: 'tfidf-cosine',
      };
    }
  }

  return best;
}

function scoreTopics(analysis, activeTab) {
  const { resolvedTokens, topicQueryVector } = analysis;
  if (resolvedTokens.length === 0) return null;

  const websiteContext = getWebsiteContextHints(activeTab);
  let best = null;

  for (const topic of INDEXED_TOPICS) {
    let bestPhraseCosine = 0;
    for (const pv of topic.phraseVectors) {
      const sim = cosineSimilarity(topicQueryVector, pv.vector);
      const effectiveSim = pv.isEntityDoc ? sim * 0.92 : sim;
      if (effectiveSim > bestPhraseCosine) {
        bestPhraseCosine = effectiveSim;
      }
    }

    if (bestPhraseCosine <= 0.05) continue;

    const { specificCount, matchedSpecific, matchedTokens } = countSpecificMatches(
      resolvedTokens,
      topic.tokenSet
    );

    const directDomainHits = resolvedTokens.filter((t) => topic.domainTokenSet.has(t));

    let score = bestPhraseCosine;
    if (directDomainHits.length > 0 && bestPhraseCosine >= 0.22) {
      score += Math.min(0.1, directDomainHits.length * 0.05);
    }
    if (bestPhraseCosine >= 0.25 && websiteContext.topics.includes(topic.id)) {
      score += 0.03;
    }

    // Strict anti-false-positive guard: penalize queries dominated by unrelated out-of-domain terms
    // (e.g., "What is the Bitcoin price right now?" has unmatched "bitcoin", "right", "now")
    if (specificCount > 0) {
      if (matchedSpecific === 0 && directDomainHits.length === 0) {
        score *= 0.15;
      } else {
        const precision = matchedSpecific / specificCount;
        if (precision < 0.45) {
          score *= 0.42;
        } else if (precision < 0.6 && directDomainHits.length === 0) {
          score *= 0.72;
        }
      }
    }

    score = Math.min(0.98, Number(score.toFixed(4)));

    if (!best || score > best.score) {
      best = {
        topic,
        score,
        cosine: Number(bestPhraseCosine.toFixed(4)),
        directDomainHits,
        matchedTokens: Array.from(new Set([...directDomainHits, ...matchedTokens])),
      };
    }
  }

  return best;
}

function filterActionsForUser(actions, currentUser) {
  return (actions || []).filter((act) => !(act.guestOnly && currentUser));
}

/**
 * Resolves a user query into a concise (1-3 short lines), explainable chatbot reply.
 * Supports either resolveBotReply(query, currentUser) or resolveBotReply(query, { currentUser, activeTab }).
 */
export function resolveBotReply(rawQuery, contextOrUser = null) {
  const currentUser =
    contextOrUser && typeof contextOrUser === 'object' && 'currentUser' in contextOrUser
      ? contextOrUser.currentUser
      : contextOrUser;
  const activeTab =
    contextOrUser && typeof contextOrUser === 'object' && 'activeTab' in contextOrUser
      ? contextOrUser.activeTab
      : 'home';

  const analysis = analyzeQuery(rawQuery);
  const { cleaned, rawTokens, resolvedTokens, corrections } = analysis;

  if (!cleaned) {
    const hasRawChars = String(rawQuery || '').trim().length > 0;
    return {
      text: enforceConciseReply(
        hasRawChars
          ? 'Could you share a bit more detail? Ask about portfolios, crew search, casting, plans, login, or support.'
          : 'Ask me about Loopiaz portfolios, crew search, casting, plans, or support.'
      ),
      actions: [],
      suggestedCategory: 'General Enquiries',
      meta: { source: hasRawChars ? 'clarification' : 'empty', score: 0, tokens: [], corrections: [] },
    };
  }

  // 1. Friendly greetings (whole-word only, never substring matches)
  if (isPureGreeting(cleaned, rawTokens, resolvedTokens)) {
    return {
      text: enforceConciseReply(
        'Hi there! Ask me about free portfolio pages, finding crew, casting calls, plans, or support.'
      ),
      actions: [],
      suggestedCategory: 'General Enquiries',
      meta: { source: 'greeting', score: 1.0, tokens: resolvedTokens, corrections },
    };
  }

  // 2. Score FAQ entries first so exact FAQ questions (like FAQ #1) are never mistaken for vague queries
  const faqCandidate = scoreFaqEntries(analysis, activeTab);
  if (faqCandidate && faqCandidate.score >= 0.95) {
    const actions = filterActionsForUser(FAQ_ACTIONS_BY_ID[faqCandidate.entry.id], currentUser);
    return {
      text: enforceConciseReply(faqCandidate.entry.answer),
      actions,
      suggestedCategory: 'General Enquiries',
      meta: {
        source: 'faq',
        faqId: faqCandidate.entry.id,
        category: faqCandidate.entry.category,
        score: faqCandidate.score,
        qCosine: faqCandidate.qCosine,
        aCosine: faqCandidate.aCosine,
        tokens: resolvedTokens,
        matchedTokens: faqCandidate.matchedTokens,
        corrections,
      },
    };
  }

  // 3. Ambiguous / ultra-vague inputs -> polite short clarification
  if (isAmbiguousQuery(cleaned, resolvedTokens)) {
    return {
      text: enforceConciseReply(
        'Could you share a bit more detail? Ask about portfolios, crew search, casting, plans, login, or support.'
      ),
      actions: [],
      suggestedCategory: 'General Enquiries',
      meta: { source: 'clarification', score: 0, tokens: resolvedTokens, corrections },
    };
  }

  // 4. Compare FAQ retrieval vs Loopiaz workflow topics
  const topicCandidate = scoreTopics(analysis, activeTab);
  const faqThreshold = Math.max(MIN_FAQ_THRESHOLD, analysis.requiredScore || MIN_FAQ_THRESHOLD);
  const topicThreshold = Math.max(MIN_TOPIC_THRESHOLD, analysis.requiredScore || MIN_TOPIC_THRESHOLD);
  const faqQualified = faqCandidate && faqCandidate.score >= faqThreshold;
  const topicQualified = topicCandidate && topicCandidate.score >= topicThreshold;
  const hasStrongWorkflowTerm = resolvedTokens.some((t) => STRONG_WORKFLOW_TOKENS.has(t));

  if (
    topicQualified &&
    (!faqQualified ||
      (hasStrongWorkflowTerm && topicCandidate.score >= faqCandidate.score - 0.08 && faqCandidate.score < 0.78) ||
      topicCandidate.score > faqCandidate.score)
  ) {
    const actions = filterActionsForUser(topicCandidate.topic.actions, currentUser);
    return {
      text: enforceConciseReply(topicCandidate.topic.reply),
      actions,
      suggestedCategory: topicCandidate.topic.category,
      meta: {
        source: 'topic',
        topicId: topicCandidate.topic.id,
        score: topicCandidate.score,
        cosine: topicCandidate.cosine,
        tokens: resolvedTokens,
        matchedTokens: topicCandidate.matchedTokens,
        corrections,
      },
    };
  }

  if (faqQualified) {
    const actions = filterActionsForUser(FAQ_ACTIONS_BY_ID[faqCandidate.entry.id], currentUser);
    return {
      text: enforceConciseReply(faqCandidate.entry.answer),
      actions,
      suggestedCategory: 'General Enquiries',
      meta: {
        source: 'faq',
        faqId: faqCandidate.entry.id,
        category: faqCandidate.entry.category,
        score: faqCandidate.score,
        qCosine: faqCandidate.qCosine,
        aCosine: faqCandidate.aCosine,
        tokens: resolvedTokens,
        matchedTokens: faqCandidate.matchedTokens,
        corrections,
      },
    };
  }

  // 5. Below-threshold fallback: concise 1-2 line response + one-click support ticket
  return {
    text: enforceConciseReply(
      "I don't have a verified answer for that on Loopiaz. Try rephrasing, or switch to Support Ticket for help."
    ),
    actions: [
      {
        type: 'ticket',
        label: 'Send as Support Ticket',
        category: 'General Enquiries',
        prefillText: String(rawQuery || '').trim(),
      },
    ],
    suggestedCategory: 'General Enquiries',
    meta: {
      source: 'fallback',
      score: Math.max(faqCandidate?.score || 0, topicCandidate?.score || 0),
      bestFaqId: faqCandidate?.entry?.id || null,
      bestFaqScore: faqCandidate?.score || 0,
      bestTopicId: topicCandidate?.topic?.id || null,
      bestTopicScore: topicCandidate?.score || 0,
      tokens: resolvedTokens,
      corrections,
    },
  };
}
