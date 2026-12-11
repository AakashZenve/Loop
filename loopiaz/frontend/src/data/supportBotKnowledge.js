/**
 * Rule-based knowledge base for the Loopiaz Support Genie Chat Bot.
 * Matches user queries to concise answers, navigation actions, or ticket escalation.
 */

export const QUICK_PROMPTS = [
  'Create my free page',
  'Find film crew',
  'Casting calls',
  'Pricing & plans',
  'Login / OTP help',
  'Raise a support ticket',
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
  if (!normalized) {
    return {
      text: 'How can I help you today? Pick a quick topic or type your question below.',
      actions: [],
      suggestedCategory: 'General Enquiries',
    };
  }

  let bestTopic = null;
  let bestScore = 0;

  for (const topic of BOT_TOPICS) {
    let score = 0;
    for (const kw of topic.keywords) {
      if (normalized.includes(kw)) {
        // Prefer longer/more specific keyword matches over short greetings
        score += kw.length + (topic.id === 'greeting' ? 0 : 3);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestTopic = topic;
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
  };
}
