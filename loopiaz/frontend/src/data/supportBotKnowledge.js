/**
 * Rule-based + preprocessed CSV FAQ knowledge base for the Loopiaz Support Genie Chat Bot.
 * Uses pre-tokenized entries and IDF weights from chatbot_faq.preprocessed.json.
 */
import preprocessedFaq from './chatbot_faq.preprocessed.json';

export const QUICK_PROMPTS = [
  'Create my free page',
  'Find film crew',
  'Casting calls',
  'Pricing & plans',
  'Login / OTP help',
  'Raise a support ticket',
];

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being',
  'do', 'does', 'did', 'can', 'could', 'will', 'would', 'should', 'may', 'might',
  'i', 'me', 'my', 'you', 'your', 'we', 'our', 'it', 'its', 'this', 'that',
  'these', 'those', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'from',
  'about', 'into', 'through', 'if', 'or', 'and', 'as', 'there', 'any', 'some',
  'all', 'what', 'where', 'when', 'why', 'how', 'who', 'which',
]);

function normalizeWord(word) {
  let w = word.toLowerCase();
  if (w === 'site') return 'website';
  if (w === 'signup') return 'register';
  if (w === 'signin') return 'login';
  if (w === 'logout') return 'logout';
  if (w.endsWith('ly') && w.length > 4) w = w.slice(0, -2);
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith('ing') && w.length > 5) return w.slice(0, -3);
  if (w.endsWith('ed') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) return w.slice(0, -1);
  return w;
}

function normalizePhrase(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\blog\s+out\b/g, 'logout')
    .replace(/\blog\s+in\b/g, 'login')
    .replace(/\bsign\s+in\b/g, 'login')
    .replace(/\bsign\s+up\b/g, 'register')
    .replace(/\buser[-\s]+friendly\b/g, 'userfriendly')
    .replace(/\b24\/7\b/g, '247');
}

function tokenize(text) {
  const normalized = normalizePhrase(text);
  const rawWords = normalized.match(/[a-z0-9]+/g) || [];
  const tokens = [];
  for (const raw of rawWords) {
    const norm = normalizeWord(raw);
    if (norm && !STOP_WORDS.has(norm)) {
      tokens.push(norm);
    }
  }
  return tokens;
}

function buildBigrams(tokens) {
  const bigrams = new Set();
  for (let i = 0; i < tokens.length - 1; i += 1) {
    bigrams.add(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return bigrams;
}

export function tokenizeQuery(rawText) {
  const normalized = normalizePhrase(rawText);
  const rawTokens = normalized.match(/[a-z0-9]+/g) || [];
  const filteredTokens = [];
  for (const raw of rawTokens) {
    const norm = normalizeWord(raw);
    if (norm && !STOP_WORDS.has(norm)) {
      filteredTokens.push(norm);
    }
  }
  return {
    rawTokens,
    filteredTokens,
    bigrams: Array.from(buildBigrams(filteredTokens)),
  };
}

const FAQ_ENTRIES = (preprocessedFaq.entries || []).map((entry) => ({
  ...entry,
  tokens: new Set(entry.tokens || []),
  answerTokens: new Set(entry.answerTokens || []),
  bigrams: new Set(entry.bigrams || []),
}));

const TOKEN_IDF = preprocessedFaq.idf || {};

function tokenWeight(token) {
  return TOKEN_IDF[token] || 2.5;
}

function matchFaqEntry(rawQuery) {
  const cleaned = normalizePhrase(rawQuery)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;

  // Support direct question number lookup like "12" or "question 12"
  const numMatch = cleaned.match(/^(?:q|question)?\s*(\d{1,2})$/);
  if (numMatch) {
    const byId = FAQ_ENTRIES.find((e) => e.id === numMatch[1]);
    if (byId) return { entry: byId, score: 1 };
  }

  const queryTokens = tokenize(rawQuery);
  if (queryTokens.length === 0) return null;
  const querySet = new Set(queryTokens);
  const queryBigrams = buildBigrams(queryTokens);

  let queryTotalWeight = 0;
  for (const t of querySet) queryTotalWeight += tokenWeight(t);

  let bestEntry = null;
  let bestScore = 0;

  for (const entry of FAQ_ENTRIES) {
    if (entry.normalizedQuestion === cleaned) {
      return { entry, score: 1 };
    }

    let qHitWeight = 0;
    let aHitWeight = 0;
    let entryTotalWeight = 0;

    const matchedTokens = [];
    for (const t of entry.tokens) {
      entryTotalWeight += tokenWeight(t);
      if (querySet.has(t)) {
        qHitWeight += tokenWeight(t);
        matchedTokens.push(t);
      }
    }

    for (const t of querySet) {
      if (!entry.tokens.has(t) && entry.answerTokens.has(t)) {
        aHitWeight += tokenWeight(t) * 0.35;
      }
    }

    if (qHitWeight === 0) continue;

    let bigramBonus = 0;
    for (const bg of queryBigrams) {
      if (entry.bigrams.has(bg)) bigramBonus += 0.08;
    }

    const queryCoverage = Math.min(1, (qHitWeight + aHitWeight) / Math.max(0.001, queryTotalWeight));
    const faqCoverage = qHitWeight / Math.max(0.001, entryTotalWeight);
    let score = (2 * queryCoverage * faqCoverage) / Math.max(0.001, queryCoverage + faqCoverage);
    score = Math.min(1, score + bigramBonus);

    if (entry.normalizedQuestion.includes(cleaned) || cleaned.includes(entry.normalizedQuestion)) {
      score = Math.max(score, 0.85);
    }

    if (score > bestScore) {
      bestScore = score;
      bestEntry = { entry, matchedTokens };
    }
  }

  return bestEntry && bestScore >= 0.42
    ? { entry: bestEntry.entry, matchedTokens: bestEntry.matchedTokens, score: bestScore }
    : null;
}

const LOOPIAZ_SPECIFIC_KEYWORDS = [
  'loopiaz', 'free page', 'portfolio', 'showreel', 'crew', 'cinematographer',
  'casting', 'audition', 'filmiaz', 'razorpay', 'otp', 'ticket', 'pricing',
  'plan', 'plans', 'pro', 'studio', 'privacy', 'gdpr', 'consent',
];

const BOT_TOPICS = [
  {
    id: 'ticket',
    keywords: ['ticket', 'support', 'human', 'agent', 'contact', 'email', 'help desk', 'bug', 'error', 'issue', 'problem', 'complaint'],
    category: 'Technical Problems',
    reply:
      'I can connect you straight to our support desk. Click below to open the Support Ticket tab with your question pre-filled, or go to the Full Support Center.',
    actions: [{ type: 'ticket', label: 'Open Support Ticket', category: 'General Enquiries' }],
  },
  {
    id: 'free-page',
    keywords: ['free page', 'portfolio', 'create page', 'join', 'studio', 'showreel', 'profile', 'register', 'sign up', 'signup'],
    category: 'Profile Issues',
    reply:
      'Every Loopiaz member gets a free public portfolio page forever (₹0, no card required) for your credits, showreel, and brief inbox.',
    actions: [
      { type: 'join', label: 'Create Free Page' },
      { type: 'navigate', tab: 'studio', label: 'Open My Studio' },
    ],
  },
  {
    id: 'crew',
    keywords: ['crew', 'find', 'hire', 'department', 'craft', 'director', 'cinematographer', 'actor', 'editor', 'sound', 'colorist', '24'],
    category: 'General Enquiries',
    reply:
      'Loopiaz connects crew across all 24 filmmaking departments. You can filter by craft, city, and languages on Discover or Find Crew.',
    actions: [
      { type: 'navigate', tab: 'find-crew', label: 'Find Crew' },
      { type: 'navigate', tab: 'discover', label: 'Browse Discover' },
    ],
  },
  {
    id: 'casting',
    keywords: ['casting', 'audition', 'job', 'role', 'apply', 'call', 'brief'],
    category: 'General Enquiries',
    reply:
      'Explore open auditions and crew calls on the Casting page, or sign in to post a new brief and receive applications directly.',
    actions: [{ type: 'navigate', tab: 'casting', label: 'View Casting Calls' }],
  },
  {
    id: 'pricing',
    keywords: ['price', 'pricing', 'plan', 'plans', 'cost', 'pay', 'payment', 'subscription', 'billing', 'razorpay', 'pro', 'upgrade'],
    category: 'Payment Issues',
    reply:
      'Your portfolio page is ₹0 forever. Optional Pro and Studio plans unlock expanded workspace and production tools with monthly or 3-month billing.',
    actions: [
      { type: 'navigate', tab: 'pricing', label: 'Compare Plans' },
      { type: 'ticket', label: 'Payment Support', category: 'Payment Issues' },
    ],
  },
  {
    id: 'auth',
    keywords: ['login', 'log in', 'sign in', 'signin', 'password', 'otp', 'phone', 'verify', 'verification', 'locked', 'account'],
    category: 'Login Problems',
    reply:
      'You can sign in with email & password or phone OTP. If an OTP code is delayed or your account is locked, we can help right away.',
    actions: [
      { type: 'navigate', tab: 'signin', label: 'Go to Sign In', guestOnly: true },
      { type: 'ticket', label: 'Login / OTP Ticket', category: 'OTP Verification Issues' },
    ],
  },
  {
    id: 'films-workspace',
    keywords: ['film', 'films', 'filmiaz', 'legend', 'legends', 'workspace', 'production', 'project'],
    category: 'General Enquiries',
    reply:
      'Check out Filmiaz for public profiles celebrating cinema legends, Films for community projects, and Production Workspace to collaborate with your unit.',
    actions: [
      { type: 'navigate', tab: 'filmiaz', label: 'Explore Filmiaz' },
      { type: 'navigate', tab: 'films', label: 'Browse Films' },
      { type: 'navigate', tab: 'workspace', label: 'Production Workspace' },
    ],
  },
  {
    id: 'privacy',
    keywords: ['privacy', 'data', 'export', 'delete', 'consent', 'gdpr', 'security', 'terms'],
    category: 'Account Issues',
    reply:
      'You can review policies, manage consent preferences, export your personal data, or close your account from Privacy Settings.',
    actions: [
      { type: 'navigate', tab: 'privacy-settings', label: 'Privacy Settings' },
      { type: 'navigate', tab: 'privacy-policy', label: 'Privacy Policy' },
    ],
  },
  {
    id: 'greeting',
    keywords: ['hi', 'hello', 'hey', 'hola', 'namaste', 'good morning', 'good afternoon', 'good evening', 'thanks', 'thank you'],
    category: 'General Enquiries',
    reply:
      'Hey! Ask me anything about creating your free page, finding crew across 24 departments, casting calls, plans, or opening a support ticket.',
    actions: [],
  },
];

/**
 * Resolves a user message into a structured bot reply with optional action chips.
 */
export function resolveBotReply(rawQuery, currentUser) {
  const normalized = String(rawQuery || '').trim().toLowerCase();
  const { rawTokens, filteredTokens, bigrams } = tokenizeQuery(rawQuery);
  if (!normalized) {
    return {
      text: 'How can I help you today? Pick a quick topic or type your question below.',
      actions: [],
      suggestedCategory: 'General Enquiries',
      tokenization: {
        rawTokens: [],
        tokens: [],
        bigrams: [],
        matchedTokens: [],
        source: 'empty',
      },
    };
  }

  const hasLoopiazDomainKeyword = LOOPIAZ_SPECIFIC_KEYWORDS.some((kw) => normalized.includes(kw));
  const faqMatch = matchFaqEntry(rawQuery);

  if (faqMatch && (!hasLoopiazDomainKeyword || faqMatch.score >= 0.75)) {
    return {
      text: faqMatch.entry.answer,
      actions: [],
      suggestedCategory: 'General Enquiries',
      tokenization: {
        rawTokens,
        tokens: filteredTokens,
        bigrams,
        matchedTokens: faqMatch.matchedTokens || [],
        source: 'faq',
        faqId: faqMatch.entry.id,
        confidence: Math.round(faqMatch.score * 100),
      },
    };
  }

  let bestTopic = null;
  let bestScore = 0;
  let bestTopicKeywords = [];

  for (const topic of BOT_TOPICS) {
    let score = 0;
    const hits = [];
    for (const kw of topic.keywords) {
      if (normalized.includes(kw)) {
        // Prefer longer/more specific keyword matches over short greetings
        score += kw.length + (topic.id === 'greeting' ? 0 : 3);
        hits.push(kw);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestTopic = topic;
      bestTopicKeywords = hits;
    }
  }

  if (bestTopic) {
    const filteredActions = (bestTopic.actions || []).filter(
      (act) => !(act.guestOnly && currentUser)
    );
    return {
      text: bestTopic.reply,
      actions: filteredActions,
      suggestedCategory: bestTopic.category,
      tokenization: {
        rawTokens,
        tokens: filteredTokens,
        bigrams,
        matchedTokens: bestTopicKeywords,
        source: 'topic',
        topicId: bestTopic.id,
      },
    };
  }

  if (faqMatch) {
    return {
      text: faqMatch.entry.answer,
      actions: [],
      suggestedCategory: 'General Enquiries',
      tokenization: {
        rawTokens,
        tokens: filteredTokens,
        bigrams,
        matchedTokens: faqMatch.matchedTokens || [],
        source: 'faq',
        faqId: faqMatch.entry.id,
        confidence: Math.round(faqMatch.score * 100),
      },
    };
  }

  return {
    text:
      'I could not find an exact match for that, but I can turn your message into a support ticket so our team gets back to you by email.',
    actions: [
      {
        type: 'ticket',
        label: 'Send as Support Ticket',
        category: 'General Enquiries',
        prefillText: rawQuery.trim(),
      },
    ],
    suggestedCategory: 'General Enquiries',
    tokenization: {
      rawTokens,
      tokens: filteredTokens,
      bigrams,
      matchedTokens: [],
      source: 'fallback',
    },
  };
}
