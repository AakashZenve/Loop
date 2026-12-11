/**
 * Shared explainable NLP engine for the Loopiaz Support Genie chatbot.
 * Used identically by both scripts/preprocess-faq.mjs (build-time) and
 * src/data/supportBotKnowledge.js (runtime) so tokenization, lemmatization,
 * stop-word filtering, and TF-IDF vectors never drift out of sync.
 */

export const DEFAULT_SUPPORT_EMAIL = 'supportloopiaz@zenvevet.com';
export const SUPPORT_PHONE = '+91 90805 00478';
export const MAX_NORMAL_REPLIES = 3;
/** Hard cap on user query length (chars) and analysed tokens, to bound CPU work on pasted/junk input. */
export const MAX_QUERY_CHARS = 300;
export const MAX_QUERY_TOKENS = 40;

/**
 * City and language names taken from the site's own Discover/Find-crew filters.
 * They are real, meaningful filter values but carry no retrieval signal, so they are
 * treated as neutral (neither matched nor counted as unknown words).
 */
export const ENTITY_TOKENS = new Set([
  'bengaluru', 'bangalore', 'banglore', 'mumbai', 'chennai', 'hyderabad', 'pune',
  'kochi', 'delhi', 'kolkata', 'india',
  'tamil', 'english', 'hindi', 'malayalam', 'kannada', 'kanada', 'telugu', 'marathi',
]);

/**
 * English stop words filtered BEFORE and AFTER lemmatization.
 * Intentionally excludes negation/contrast/discriminator words such as:
 * "not", "no", "without", "never", "after", "before", "another", "all",
 * "one", "multiple", "different" because they change question intent.
 */
export const STOP_WORDS = new Set([
  'a', 'an', 'the',
  'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being',
  'do', 'does', 'did', 'done',
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  'have', 'has', 'had',
  'i', 'me', 'my', 'mine', 'myself',
  'you', 'your', 'yours', 'yourself',
  'we', 'us', 'our', 'ours', 'ourselves',
  'he', 'him', 'his', 'himself',
  'she', 'her', 'hers', 'herself',
  'it', 'its', 'itself',
  'they', 'them', 'their', 'theirs', 'themselves',
  'this', 'that', 'these', 'those',
  'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'from',
  'about', 'into', 'onto', 'through', 'over', 'under', 'between',
  'if', 'or', 'and', 'but', 'as', 'so', 'than', 'then',
  'there', 'here', 'any', 'some', 'both', 'each', 'few', 'such',
  'just', 'very', 'too', 'also', 'please', 'pls', 'kindly',
  'what', 'where', 'when', 'why', 'how', 'who', 'whom', 'which', 'whose',
  'want', 'need', 'let', 'tell', 'know', 'like', 'really', 'actually',
  'get', 'got', 'totally', 'completely', 'located', 'currently',
  'something', 'anything', 'everything', 'things', 'thing', 'stuff',
  'much', 'long', 'way', 'ways', 'able', 'own',
]);

/**
 * Words that must NEVER be suffix-stripped by heuristic fallback rules
 * (fixes historical bugs like "this" -> "thi", "does" -> "doe",
 * "userfriendly" -> "userfriend", "status" -> "statu").
 */
const PROTECTED_WORDS = new Set([
  'this', 'does', 'was', 'has', 'his', 'its', 'yes', 'always',
  'status', 'focus', 'basis', 'access', 'process', 'address', 'business',
  'series', 'news', 'loopiaz', 'filmiaz', 'userfriendly', 'friendly',
  'only', 'reply', 'apply', 'family', 'daily', 'really', 'early',
  'mobile', 'profile', 'file', 'browse', 'close', 'create', 'delete',
  'update', 'change', 'page', 'service', 'feature', 'message', 'issue',
  'homepage', 'workspace', 'price', 'guide', 'use', 'website', 'browser',
  'computer', 'password', 'dashboard', 'interactive', 'interface',
  'multiple', 'permanent', 'another', 'visible', 'technical', 'general',
  'specific', 'incorrect', 'available', 'different', 'desktop', 'chatbot',
  'conversation', 'information', 'portfolio', 'showreel',
  'casting', 'audition', 'privacy', 'consent',
  'support', 'ticket', 'studio', 'credit', 'brief', 'crew', 'film',
  'craft', 'department', 'actor', 'director', 'cinematographer', 'editor',
  'sound', 'writer', 'producer', 'colorist', 'gaffer', 'animator',
  'composer', 'choreographer', 'photographer', 'stunt', 'vfx',
  'razorpay', 'twilio', 'otp', 'email', 'phone', 'sms', '24x7',
  'freepage', 'login', 'logout', 'register', 'without', 'after', 'before',
  'purpose',
]);

/**
 * Dictionary-first lemmatization for common inflections and domain terms.
 * Exported so typo correction can also match inflected surface forms (e.g., "pricng" -> "pricing" -> "price").
 */
export const LEMMA_MAP = {
  site: 'website',
  sites: 'website',
  websites: 'website',
  webapp: 'website',
  platform: 'website',
  signup: 'register',
  registering: 'register',
  registered: 'register',
  registers: 'register',
  registration: 'register',
  signin: 'login',
  logins: 'login',
  logging: 'login',
  logged: 'login',
  authenticate: 'login',
  authentication: 'login',
  signout: 'logout',
  creating: 'create',
  created: 'create',
  creates: 'create',
  creation: 'create',
  making: 'create',
  build: 'create',
  building: 'create',
  deleting: 'delete',
  deleted: 'delete',
  deletes: 'delete',
  deletion: 'delete',
  removing: 'delete',
  removed: 'delete',
  remove: 'delete',
  erase: 'delete',
  erasing: 'delete',
  editing: 'edit',
  edited: 'edit',
  edits: 'edit',
  modifying: 'edit',
  modified: 'edit',
  modify: 'edit',
  updating: 'update',
  updated: 'update',
  updates: 'update',
  changing: 'change',
  changed: 'change',
  changes: 'change',
  using: 'use',
  used: 'use',
  uses: 'use',
  usage: 'use',
  submitting: 'submit',
  submitted: 'submit',
  submits: 'submit',
  submission: 'submit',
  submissions: 'submit',
  loading: 'load',
  loaded: 'load',
  loads: 'load',
  stopping: 'stop',
  stopped: 'stop',
  stops: 'stop',
  responding: 'respond',
  responded: 'respond',
  responds: 'respond',
  receiving: 'receive',
  received: 'receive',
  receives: 'receive',
  storing: 'store',
  stored: 'store',
  stores: 'store',
  storage: 'store',
  saving: 'save',
  saved: 'save',
  saves: 'save',
  refreshing: 'refresh',
  refreshed: 'refresh',
  refreshes: 'refresh',
  reloading: 'refresh',
  reloaded: 'refresh',
  reload: 'refresh',
  uploading: 'upload',
  uploaded: 'upload',
  uploads: 'upload',
  downloading: 'download',
  downloaded: 'download',
  downloads: 'download',
  exporting: 'export',
  exported: 'export',
  exports: 'export',
  filtering: 'filter',
  filtered: 'filter',
  filters: 'filter',
  searching: 'search',
  searched: 'search',
  searches: 'search',
  finding: 'find',
  found: 'find',
  finds: 'find',
  navigating: 'navigate',
  navigated: 'navigate',
  navigates: 'navigate',
  navigation: 'navigate',
  accessing: 'access',
  accessed: 'access',
  accesses: 'access',
  accessible: 'access',
  accessibility: 'access',
  open: 'access',
  opening: 'access',
  forgetting: 'forget',
  forgot: 'forget',
  forgotten: 'forget',
  forgets: 'forget',
  lost: 'forget',
  recover: 'forget',
  recovery: 'forget',
  recovering: 'forget',
  reset: 'forget',
  resetting: 'forget',
  seeing: 'see',
  saw: 'see',
  seen: 'see',
  sees: 'see',
  viewing: 'view',
  viewed: 'view',
  views: 'view',
  asking: 'ask',
  asked: 'ask',
  asks: 'ask',
  working: 'work',
  worked: 'work',
  works: 'work',
  trying: 'try',
  tried: 'try',
  tries: 'try',
  applying: 'apply',
  applied: 'apply',
  applies: 'apply',
  applications: 'apply',
  application: 'apply',
  understanding: 'understand',
  understood: 'understand',
  understands: 'understand',
  solving: 'solve',
  solved: 'solve',
  solves: 'solve',
  fixing: 'solve',
  fixed: 'solve',
  fix: 'solve',
  resolving: 'solve',
  resolved: 'solve',
  resolve: 'solve',
  entering: 'enter',
  entered: 'enter',
  enters: 'enter',
  typing: 'enter',
  typed: 'enter',
  displaying: 'display',
  displayed: 'display',
  displays: 'display',
  requiring: 'require',
  required: 'require',
  requires: 'require',
  providing: 'provide',
  provided: 'provide',
  provides: 'provide',
  offering: 'provide',
  offered: 'provide',
  offers: 'provide',
  supporting: 'support',
  supported: 'support',
  supports: 'support',
  guiding: 'guide',
  guided: 'guide',
  guides: 'guide',
  guidance: 'guide',
  performing: 'perform',
  performed: 'perform',
  performs: 'perform',
  returning: 'return',
  returned: 'return',
  returns: 'return',
  browsing: 'browse',
  browsed: 'browse',
  browses: 'browse',
  posting: 'post',
  posted: 'post',
  posts: 'post',
  add: 'post',
  added: 'post',
  adding: 'post',
  publishing: 'post',
  published: 'post',
  publish: 'post',
  happening: 'happen',
  happened: 'happen',
  happens: 'happen',
  slowly: 'slow',
  sluggish: 'slow',
  lagging: 'slow',
  laggy: 'slow',
  permanently: 'permanent',
  entries: 'entry',
  items: 'entry',
  item: 'entry',
  records: 'entry',
  record: 'entry',
  queries: 'question',
  query: 'question',
  questions: 'question',
  answers: 'answer',
  replies: 'reply',
  messages: 'message',
  categories: 'category',
  policies: 'policy',
  galleries: 'gallery',
  functionalities: 'feature',
  functionality: 'feature',
  features: 'feature',
  services: 'service',
  sections: 'section',
  pages: 'page',
  screen: 'page',
  screens: 'page',
  buttons: 'button',
  browsers: 'browser',
  files: 'file',
  operations: 'operation',
  tasks: 'operation',
  actions: 'operation',
  accounts: 'account',
  passwords: 'password',
  passcode: 'password',
  tickets: 'ticket',
  details: 'detail',
  info: 'information',
  issues: 'issue',
  problems: 'problem',
  errors: 'error',
  bugs: 'error',
  bug: 'error',
  plans: 'plan',
  subscriptions: 'plan',
  subscription: 'plan',
  tiers: 'plan',
  prices: 'price',
  pricing: 'price',
  costs: 'cost',
  fees: 'cost',
  fee: 'cost',
  payments: 'payment',
  billing: 'payment',
  profiles: 'profile',
  portfolios: 'portfolio',
  showreels: 'showreel',
  films: 'film',
  movies: 'film',
  movie: 'film',
  credits: 'credit',
  briefs: 'brief',
  projects: 'project',
  crafts: 'craft',
  departments: 'department',
  roles: 'role',
  photos: 'photo',
  images: 'photo',
  image: 'photo',
  pictures: 'photo',
  picture: 'photo',
  attachments: 'attachment',
  attach: 'upload',
  attaching: 'upload',
  phones: 'phone',
  mobiles: 'mobile',
  smartphone: 'mobile',
  smartphones: 'mobile',
  cellphone: 'mobile',
  handset: 'mobile',
  computers: 'computer',
  laptop: 'computer',
  laptops: 'computer',
  devices: 'computer',
  device: 'computer',
  pc: 'desktop',
  auditions: 'audition',
  jobs: 'job',
  members: 'member',
  users: 'user',
  cinematographers: 'cinematographer',
  cinematography: 'cinematographer',
  dop: 'cinematographer',
  cameraman: 'cinematographer',
  directors: 'director',
  actors: 'actor',
  actress: 'actor',
  editors: 'editor',
  writers: 'writer',
  producers: 'producer',
  colorists: 'colorist',
  gaffers: 'gaffer',
  composers: 'composer',
  navbar: 'menu',
  menubar: 'menu',
  bot: 'chatbot',
  assistant: 'chatbot',
  genie: 'chatbot',
  wrong: 'incorrect',
  mistake: 'incorrect',
  mistakes: 'incorrect',
  typo: 'incorrect',
  unresponsive: 'respond',
  frozen: 'stop',
  froze: 'stop',
  crashed: 'stop',
  crashing: 'stop',
  crash: 'stop',
  stuck: 'stop',
  clicking: 'button',
  clickable: 'button',
  hidden: 'visible',
  missing: 'visible',
  invisible: 'visible',
  chrome: 'browser',
  firefox: 'browser',
  safari: 'browser',
  edge: 'browser',
  conversations: 'conversation',
  chats: 'conversation',
  chat: 'conversation',
  become: 'join',
  becoming: 'join',
  unable: 'not',
  lose: 'delete',
  designer: 'craft',
  short: 'film',
  pay: 'payment',
  paying: 'payment',
  paid: 'payment',
  fail: 'error',
  failed: 'error',
  fails: 'error',
  failing: 'error',
  failure: 'error',
  iphone: 'mobile',
  android: 'mobile',
  ipad: 'mobile',
  tablet: 'mobile',
  humans: 'human',
  agents: 'agent',
  upgrades: 'upgrade',
  upgrading: 'upgrade',
  verifying: 'verify',
  verified: 'verify',
  verification: 'verify',
  locked: 'login',
  lockout: 'login',
  legends: 'filmiaz',
  legend: 'filmiaz',
  hiring: 'hire',
  hired: 'hire',
  recruit: 'hire',
  recruiting: 'hire',
  shortlists: 'shortlist',
  teammates: 'teammate',
  white: 'blank',
  empty: 'blank',
  arriving: 'otp',
  delayed: 'otp',
  raise: 'ticket',
  raising: 'ticket',
  check: 'view',
  checking: 'view',
};

/**
 * Curated query-time synonym expansion (weighted below exact tokens so
 * exact wording always wins while genuine paraphrases match reliably).
 */
export const SYNONYM_MAP = {
  loopiaz: ['website'],
  website: ['loopiaz'],
  forget: ['password'],
  password: ['login'],
  login: ['account', 'access'],
  logout: ['account'],
  register: ['create', 'account', 'join'],
  join: ['register', 'create', 'freepage'],
  freepage: ['portfolio', 'profile', 'free', 'page'],
  portfolio: ['freepage', 'profile', 'studio', 'showreel'],
  showreel: ['portfolio', 'studio'],
  studio: ['dashboard', 'profile', 'portfolio'],
  dashboard: ['studio', 'workspace'],
  workspace: ['project', 'shortlist', 'teammate', 'dashboard'],
  crew: ['department', 'craft', 'find', 'hire', 'talent'],
  hire: ['crew', 'find', 'casting'],
  talent: ['crew', 'actor'],
  casting: ['audition', 'job', 'apply', 'role', 'brief'],
  audition: ['casting', 'role', 'apply'],
  job: ['casting', 'apply'],
  brief: ['casting', 'crew'],
  price: ['plan', 'cost', 'payment', 'upgrade', 'free'],
  cost: ['price', 'plan', 'payment'],
  plan: ['price', 'upgrade', 'payment', 'pro'],
  payment: ['razorpay', 'price', 'plan'],
  razorpay: ['payment', 'plan'],
  otp: ['verify', 'phone', 'login'],
  verify: ['otp', 'login'],
  mobile: ['phone'],
  phone: ['mobile', 'otp'],
  desktop: ['computer'],
  computer: ['desktop'],
  another: ['different'],
  different: ['another'],
  blank: ['page', 'error'],
  slow: ['load'],
  refresh: ['page', 'delete'],
  edit: ['change', 'update'],
  change: ['edit', 'update'],
  update: ['edit', 'change'],
  delete: ['entry', 'account'],
  post: ['entry', 'submit'],
  browse: ['view', 'search'],
  view: ['browse', 'see'],
  download: ['export', 'file'],
  export: ['download', 'privacy', 'data'],
  search: ['find', 'filter'],
  find: ['search', 'crew'],
  filter: ['search', 'department'],
  upload: ['file', 'photo', 'attachment'],
  photo: ['upload', 'gallery', 'profile'],
  attachment: ['upload', 'ticket', 'file'],
  homepage: ['home', 'return'],
  home: ['homepage'],
  menu: ['navigate', 'section'],
  navigate: ['menu', 'section'],
  section: ['page', 'menu', 'visible'],
  privacy: ['consent', 'policy', 'data', 'export'],
  consent: ['privacy', 'policy'],
  data: ['information', 'privacy', 'export'],
  information: ['detail', 'data'],
  detail: ['information', 'account'],
  support: ['ticket', 'contact', 'help', 'technical'],
  ticket: ['support', 'contact', 'issue'],
  contact: ['support', 'ticket', 'email'],
  error: ['issue', 'problem', 'message'],
  issue: ['problem', 'error', 'technical'],
  problem: ['issue', 'error', 'technical'],
  technical: ['issue', 'problem', 'error'],
  chatbot: ['question', 'conversation', 'guide'],
  permanent: ['store'],
  store: ['permanent', 'save'],
  save: ['store', 'submit'],
  submit: ['form', 'button'],
  form: ['submit', 'information'],
  followup: ['multiple', 'conversation'],
  many: ['multiple'],
  easy: ['userfriendly'],
  friendly: ['userfriendly'],
  always: ['24x7', 'available'],
  online: ['24x7', 'available'],
  film: ['filmiaz', 'credit'],
  filmiaz: ['film'],
  member: ['register', 'join', 'freepage', 'account'],
  look: ['search', 'find', 'view'],
  see: ['view', 'browse'],
  people: ['crew', 'talent'],
  person: ['crew', 'talent'],
  city: ['location', 'filter', 'search'],
  location: ['city', 'filter'],
  account: ['register', 'login'],
  profile: ['information', 'crew', 'portfolio'],
  free: ['freepage', 'price', 'plan'],
};

/**
 * High-frequency generic platform tokens that should NOT alone justify
 * matching an FAQ when the user's query contains unmatched specific words.
 */
export const GENERIC_TOKENS = new Set([
  'website', 'loopiaz', 'page', 'use', 'feature', 'information',
  'service', 'section', 'available', 'access', 'work', 'help',
  'provide', 'support', 'question', 'ask', 'make', 'perform', 'view', 'include',
]);

/**
 * Very vague single-concept queries that warrant a short clarification
 * rather than guessing a specific FAQ.
 */
export const AMBIGUOUS_QUERIES = new Set([
  'help', 'help me', 'issue', 'problem', 'something', 'anything', 'stuff',
  'question', 'info', 'information', 'details', 'detail', 'check', 'test',
  'testing', 'hmm', 'ok', 'okay', 'what', 'why', 'how', 'broken', 'not working',
  'error', 'it is not working', 'does not work', 'need help', 'can you help',
  'website', 'loopiaz', 'this website', 'page', 'feature',
]);

/**
 * Normalizes punctuation, contractions, possessives, and canonical multi-word phrases.
 */
export function normalizePhrase(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/\bcan't\b/g, 'can not')
    .replace(/\bcannot\b/g, 'can not')
    .replace(/\bcant\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/\bwont\b/g, 'will not')
    .replace(/\bdon't\b/g, 'do not')
    .replace(/\bdont\b/g, 'do not')
    .replace(/\bdoesn't\b/g, 'does not')
    .replace(/\bdoesnt\b/g, 'does not')
    .replace(/\bdidn't\b/g, 'did not')
    .replace(/\bdidnt\b/g, 'did not')
    .replace(/\bisn't\b/g, 'is not')
    .replace(/\bisnt\b/g, 'is not')
    .replace(/\baren't\b/g, 'are not')
    .replace(/\barent\b/g, 'are not')
    .replace(/\bwasn't\b/g, 'was not')
    .replace(/\bweren't\b/g, 'were not')
    .replace(/\bhaven't\b/g, 'have not')
    .replace(/\bhasn't\b/g, 'has not')
    .replace(/\bshouldn't\b/g, 'should not')
    .replace(/\bwouldn't\b/g, 'would not')
    .replace(/\bcouldn't\b/g, 'could not')
    .replace(/\bi'm\b/g, 'i am')
    .replace(/\bi've\b/g, 'i have')
    .replace(/\bi'd\b/g, 'i would')
    .replace(/\bwhat's\b/g, 'what is')
    .replace(/\bwhere's\b/g, 'where is')
    .replace(/\bwho's\b/g, 'who is')
    .replace(/\bhow's\b/g, 'how is')
    .replace(/\bit's\b/g, 'it is')
    .replace(/\bthat's\b/g, 'that is')
    .replace(/\bthere's\b/g, 'there is')
    .replace(/\byou're\b/g, 'you are')
    .replace(/\bwe're\b/g, 'we are')
    .replace(/\bthey're\b/g, 'they are')
    .replace(/\b([a-z0-9]+)'s\b/g, '$1')
    // Canonical purpose question phrasing ("What is this website about?", "What is Loopiaz for?")
    .replace(/\bwhat\s+(?:is|does)\s+(?:this\s+)?(?:website|site|loopiaz)\s+(?:about|for|do)\b/g, 'website purpose')
    .replace(/\b(?:tell\s+me\s+)?what\s+(?:this\s+)?(?:website|site|loopiaz)\s+is\s+(?:about|for)\b/g, 'website purpose')
    .replace(/\b(?:tell\s+me\s+)?about\s+(?:this\s+)?(?:website|site|loopiaz)\b/g, 'website purpose')
    // Multi-word phrasal verbs (base and progressive forms)
    .replace(/\b(?:log|logging|sign|signing)\s*-?\s*out\b/g, 'logout')
    .replace(/\b(?:log|logging|sign|signing)\s*-?\s*in\b/g, 'login')
    .replace(/\b(?:sign|signing)\s*-?\s*up\b/g, 'register')
    .replace(/\bhome\s*-?\s*(?:page|screen)\b/g, 'homepage')
    .replace(/\buser\s*-?\s*friendly\b/g, 'userfriendly')
    .replace(/\beasy\s+to\s+use\b/g, 'userfriendly')
    .replace(/\b24\s*\/\s*7\b/g, '24x7')
    .replace(/\b24\s*x\s*7\b/g, '24x7')
    .replace(/\b24\s+hours\b/g, '24x7')
    .replace(/\ball\s+the\s+time\b/g, '24x7')
    .replace(/\bchat\s*-?\s*bot\b/g, 'chatbot')
    .replace(/\bshow\s*-?\s*reel\b/g, 'showreel')
    .replace(/\bfree\s+page\b/g, 'freepage')
    .replace(/\bhelp\s*-?\s*desk\b/g, 'support')
    .replace(/\bmy\s+studio\b/g, 'studio')
    .replace(/\bproduction\s+workspace\b/g, 'workspace')
    .replace(/\bcasting\s+calls?\b/g, 'casting')
    .replace(/\bdirector\s+of\s+photography\b/g, 'cinematographer')
    .replace(/\bone\s*-?\s*time\s+password\b/g, 'otp')
    .replace(/\b(?:white|blank|empty)\s+(?:screen|page)\b/g, 'blank page')
    .replace(/\bfollow\s*-?\s*up\b/g, 'followup')
    .replace(/\b(?:go|get)\s+back\b/g, 'return')
    .replace(/\bhow\s+many\b/g, 'multiple');
}

/**
 * Cleanly normalizes a single word without corrupting protected words or stop words.
 */
export function lemmatizeWord(rawWord) {
  const w = String(rawWord || '').toLowerCase().trim();
  if (!w) return '';
  if (STOP_WORDS.has(w)) return w;
  if (LEMMA_MAP[w]) return LEMMA_MAP[w];
  if (PROTECTED_WORDS.has(w)) return w;

  // Safe morphological fallback for unseen words
  if (w.length > 4 && w.endsWith('ies')) {
    return `${w.slice(0, -3)}y`;
  }
  if (w.length > 4 && /(ches|shes|xes|zes)$/.test(w)) {
    return w.slice(0, -2);
  }
  if (
    w.length > 4 &&
    w.endsWith('s') &&
    !w.endsWith('ss') &&
    !w.endsWith('us') &&
    !w.endsWith('is') &&
    !w.endsWith('os') &&
    !w.endsWith('as') &&
    !w.endsWith('es')
  ) {
    return w.slice(0, -1);
  }
  return w;
}

/**
 * Produces normalized, stop-word-filtered, lemmatized tokens.
 */
export function tokenize(text) {
  const normalized = normalizePhrase(text);
  const rawWords = normalized.match(/[a-z0-9]+/g) || [];
  const tokens = [];

  for (const raw of rawWords) {
    if (raw.length === 1 && !/^\d$/.test(raw)) continue;
    // Check STOP_WORDS BEFORE lemmatization so "this", "does", etc. are never mangled
    if (STOP_WORDS.has(raw)) continue;

    const lemma = lemmatizeWord(raw);
    if (!lemma || STOP_WORDS.has(lemma)) continue;
    if (lemma.length === 1 && !/^\d$/.test(lemma)) continue;

    tokens.push(lemma);
  }
  return tokens;
}

export function normalizeForExactMatch(text) {
  return normalizePhrase(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildBigrams(tokens) {
  const bigrams = [];
  for (let i = 0; i < tokens.length - 1; i += 1) {
    bigrams.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return bigrams;
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance supporting
 * insertions, deletions, substitutions, and adjacent transpositions.
 */
export function damerauLevenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

/**
 * Bounded spelling correction for out-of-vocabulary query tokens against
 * known lemmas and surface inflections, then lemmatizes the matched word.
 */
export function correctTypo(token, vocabularyArray, vocabularySet) {
  if (!token || vocabularySet.has(token) || STOP_WORDS.has(token)) {
    return null;
  }
  if (!/^[a-z]{4,}$/.test(token)) {
    return null;
  }

  const maxDist = token.length >= 7 ? 2 : 1;
  let bestCandidate = null;
  let bestDist = maxDist + 1;
  let bestPrefixMatch = -1;

  for (const vocabWord of vocabularyArray) {
    if (!/^[a-z]{4,}$/.test(vocabWord)) continue;
    if (Math.abs(vocabWord.length - token.length) > maxDist) continue;
    if ((token.length <= 5 || maxDist === 2) && vocabWord[0] !== token[0]) continue;

    const dist = damerauLevenshtein(token, vocabWord);
    if (dist > maxDist) continue;
    if (dist === 2 && (vocabWord.length < 7 || token.slice(0, 2) !== vocabWord.slice(0, 2))) {
      continue;
    }

    let prefixMatch = 0;
    const minLen = Math.min(token.length, vocabWord.length);
    while (prefixMatch < minLen && token[prefixMatch] === vocabWord[prefixMatch]) {
      prefixMatch += 1;
    }

    if (
      dist < bestDist ||
      (dist === bestDist && prefixMatch > bestPrefixMatch)
    ) {
      bestDist = dist;
      bestPrefixMatch = prefixMatch;
      bestCandidate = vocabWord;
    }
  }

  if (!bestCandidate) return null;
  const canonical = lemmatizeWord(bestCandidate);
  if (!canonical || STOP_WORDS.has(canonical)) return null;
  return { from: token, to: canonical, matchedSurface: bestCandidate, distance: bestDist };
}

/**
 * Smooth IDF computation: ln((N + 1) / (df + 1)) + 1
 */
export function computeIdfMap(documentTermMaps) {
  const df = new Map();
  const n = Math.max(1, documentTermMaps.length);

  for (const termMap of documentTermMaps) {
    for (const term of Object.keys(termMap)) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const idf = {};
  for (const [term, count] of df.entries()) {
    idf[term] = Number((Math.log((n + 1) / (count + 1)) + 1.0).toFixed(4));
  }
  return idf;
}

/**
 * Builds an L2-normalized sparse TF-IDF vector from a term -> weight map.
 */
export function buildTfIdfVector(weightedTerms, idfMap, defaultOovIdf = 4.5) {
  const raw = {};
  let normSq = 0;

  for (const [term, tfWeight] of Object.entries(weightedTerms)) {
    if (!tfWeight || tfWeight <= 0) continue;
    const idf = idfMap[term] ?? defaultOovIdf;
    const val = (1 + Math.log(1 + tfWeight)) * idf;
    raw[term] = val;
    normSq += val * val;
  }

  const norm = Math.sqrt(normSq);
  if (norm <= 0) return {};

  const normalized = {};
  for (const [term, val] of Object.entries(raw)) {
    normalized[term] = Number((val / norm).toFixed(5));
  }
  return normalized;
}

/**
 * Cosine similarity between two L2-normalized sparse TF-IDF vectors.
 */
export function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB) return 0;
  let dot = 0;
  const keysA = Object.keys(vecA);
  for (let i = 0; i < keysA.length; i += 1) {
    const k = keysA[i];
    if (vecB[k] !== undefined) {
      dot += vecA[k] * vecB[k];
    }
  }
  return Math.max(0, Math.min(1, dot));
}

/**
 * Builds weighted term map for an FAQ entry's question + bigrams + category.
 */
export function buildFaqDocumentTerms(question, category) {
  const qTokens = tokenize(question);
  const qBigrams = buildBigrams(qTokens);
  const catTokens = tokenize(category);
  const terms = {};

  for (const t of qTokens) {
    terms[t] = (terms[t] || 0) + 1.0;
  }
  for (const bg of qBigrams) {
    terms[bg] = (terms[bg] || 0) + 0.65;
  }
  for (const ct of catTokens) {
    if (!terms[ct]) {
      terms[ct] = 0.25;
    }
  }
  return { qTokens, qBigrams, catTokens, terms };
}

/**
 * Builds weighted term map for an FAQ entry's answer text.
 */
export function buildAnswerTerms(answer) {
  const aTokens = tokenize(answer);
  const terms = {};
  for (const t of aTokens) {
    terms[t] = (terms[t] || 0) + 1.0;
  }
  return { aTokens, terms };
}

/**
 * Infers likely FAQ categories from query tokens for contextual ranking.
 */
export function inferQueryCategories(tokens) {
  const tokenSet = new Set(tokens);
  const categories = new Set();

  if (['navigate', 'homepage', 'menu', 'return', 'section', 'load'].some((t) => tokenSet.has(t))) {
    categories.add('Website navigation');
  }
  if (['login', 'logout', 'register', 'account', 'password', 'forget', 'otp', 'detail'].some((t) => tokenSet.has(t))) {
    categories.add('Account and accessibility');
  }
  if (['submit', 'form', 'edit', 'delete', 'incorrect', 'upload', 'search', 'filter', 'download', 'export', 'entry'].some((t) => tokenSet.has(t))) {
    categories.add('User interaction and operations');
  }
  if (['slow', 'blank', 'respond', 'error', 'refresh', 'visible', 'browser', 'stop', 'permanent', 'store', 'computer', 'another', 'issue', 'problem'].some((t) => tokenSet.has(t))) {
    categories.add('Troubleshooting and FAQs');
  }
  if (['chatbot', 'conversation', 'understand', 'solve', 'guide', 'multiple'].some((t) => tokenSet.has(t))) {
    categories.add('Chatbot-related questions');
  }
  if (['feature', 'service', 'interactive', 'interface', 'mobile', 'desktop', 'dashboard', '24x7', 'operation', 'without'].some((t) => tokenSet.has(t))) {
    categories.add('Features and functionalities');
  }
  if (['userfriendly', 'main', 'purpose', 'website'].some((t) => tokenSet.has(t))) {
    categories.add('General');
  }
  return categories;
}

/**
 * Maps the current website tab (activeTab) to related FAQ categories & topics
 * for subtle context-aware tie-breaking.
 */
export function getWebsiteContextHints(activeTab) {
  const tab = String(activeTab || 'home').toLowerCase();
  const map = {
    home: { categories: ['General', 'Website navigation'], topics: ['free-page', 'crew'] },
    discover: { categories: ['User interaction and operations', 'Features and functionalities'], topics: ['crew'] },
    'find-crew': { categories: ['User interaction and operations', 'Features and functionalities'], topics: ['crew'] },
    casting: { categories: ['User interaction and operations'], topics: ['casting'] },
    films: { categories: ['Features and functionalities'], topics: ['films-workspace'] },
    filmiaz: { categories: ['General', 'Features and functionalities'], topics: ['films-workspace'] },
    pricing: { categories: ['Features and functionalities'], topics: ['pricing'] },
    studio: { categories: ['Account and accessibility', 'User interaction and operations'], topics: ['free-page'] },
    workspace: { categories: ['Features and functionalities'], topics: ['films-workspace'] },
    'privacy-settings': { categories: ['Account and accessibility', 'User interaction and operations'], topics: ['privacy'] },
    'privacy-policy': { categories: ['Account and accessibility'], topics: ['privacy'] },
    support: { categories: ['Troubleshooting and FAQs'], topics: ['ticket'] },
  };
  return map[tab] || { categories: [], topics: [] };
}

/**
 * Builds the exact 3-line support-limit response using the backend-configured
 * support email when present, falling back to DEFAULT_SUPPORT_EMAIL.
 */
export function buildSupportLimitReply(configuredEmail) {
  const trimmedEmail = typeof configuredEmail === 'string' ? configuredEmail.trim() : '';
  const email = trimmedEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
    ? trimmedEmail
    : DEFAULT_SUPPORT_EMAIL;

  return `I’ve reached the 3-reply limit for this chat. Please contact our support team:\nEmail: ${email}\nPhone: ${SUPPORT_PHONE}`;
}

/**
 * Verifies and enforces concise chatbot replies:
 * - Maximum 3 logical lines (separated by \n)
 * - Clean sentence-level capping (never truncates mid-sentence)
 */
export function enforceConciseReply(text, maxLines = 3, maxChars = 190) {
  const raw = String(text || '').trim();
  if (!raw) return '';

  if (raw.includes('\n')) {
    const lines = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, maxLines);
    return lines.join('\n');
  }

  if (raw.length <= maxChars) return raw;

  const sentences = raw.match(/[^.!?]+[.!?]+/g) || [raw];
  let out = '';
  for (const s of sentences) {
    const candidate = out ? `${out} ${s.trim()}` : s.trim();
    if (candidate.length <= maxChars || !out) {
      out = candidate;
    } else {
      break;
    }
  }
  return out;
}
