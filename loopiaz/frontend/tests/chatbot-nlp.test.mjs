import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import preprocessedFaq from '../src/data/chatbot_faq.preprocessed.json' with { type: 'json' };
import { buildPreprocessedFaqPayload, computeCsvChecksum } from '../scripts/preprocess-faq.mjs';
import {
  DEFAULT_SUPPORT_EMAIL,
  SUPPORT_PHONE,
  buildSupportLimitReply,
  cosineSimilarity,
  damerauLevenshtein,
  lemmatizeWord,
  tokenize,
} from '../src/data/nlpEngine.js';
import {
  BOT_TOPICS,
  FAQ_ENTRIES,
  MIN_FAQ_THRESHOLD,
  QUICK_PROMPTS,
  analyzeQuery,
  resolveBotReply,
} from '../src/data/supportBotKnowledge.js';
import { buildWelcomeMessage } from '../src/data/chatSession.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CSV_PATH = path.resolve(__dirname, '../src/data/chatbot_faq.csv');

function assertConciseReply(text, label) {
  assert.equal(typeof text, 'string', `${label}: reply must be a string`);
  const trimmed = text.trim();
  assert.ok(trimmed.length > 0, `${label}: reply must not be empty`);

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  assert.ok(
    lines.length >= 1 && lines.length <= 3,
    `${label}: expected 1-3 lines, got ${lines.length} (${JSON.stringify(trimmed)})`
  );
  assert.ok(
    trimmed.length <= 190,
    `${label}: reply too long (${trimmed.length} chars > 190) -> ${trimmed}`
  );
  // Ensure sentences are never truncated halfway through with ellipsis or trailing fragment
  const lastLine = lines[lines.length - 1];
  const isPhoneOrEmailLine = /^(Email:|Phone:)/.test(lastLine);
  if (!isPhoneOrEmailLine) {
    assert.match(
      lastLine,
      /[.!?]$/,
      `${label}: reply must end cleanly with sentence punctuation, got: ${lastLine}`
    );
  }
  assert.ok(!trimmed.includes('...'), `${label}: reply must not truncate with ellipsis`);
  // Must not leak internal NLP debugging terms to normal users
  assert.doesNotMatch(trimmed, /\bTF-IDF\b|\bcosine\b|\bFAQ #\d+\b/i, `${label}: leaked NLP internals`);
}

test('Text normalization & lemmatization fixes historical stemming bugs', () => {
  // "this" and "does" must be filtered as stop words, never stemmed to "thi" or "doe"
  assert.equal(lemmatizeWord('this'), 'this');
  assert.equal(lemmatizeWord('does'), 'does');
  assert.deepEqual(tokenize('What is this website about?'), ['website', 'purpose']);
  assert.deepEqual(tokenize('Does this website require login?'), ['website', 'require', 'login']);

  // Possessive 's must not create stray "s" token
  const tokens247 = tokenize("Are the website's features available 24/7?");
  assert.ok(!tokens247.includes('s'), `Unexpected stray "s" token in ${JSON.stringify(tokens247)}`);
  assert.ok(tokens247.includes('24x7'));
  assert.ok(tokens247.includes('feature'));

  // No broken stems for common verbs/adjectives
  assert.equal(lemmatizeWord('creating'), 'create');
  assert.equal(lemmatizeWord('deleting'), 'delete');
  assert.equal(lemmatizeWord('submitting'), 'submit');
  assert.equal(lemmatizeWord('receiving'), 'receive');
  assert.equal(lemmatizeWord('stored'), 'store');
  assert.equal(lemmatizeWord('userfriendly'), 'userfriendly');

  // Verify preprocessed vocabulary contains zero broken historical stems
  for (const broken of ['thi', 'doe', 's', 'userfriend', 'submitt', 'receiv', 'stor']) {
    assert.equal(
      preprocessedFaq.idf[broken],
      undefined,
      `Broken stem "${broken}" should not exist in preprocessed IDF vocabulary`
    );
  }
});

test('CSV dataset and preprocessed JSON are strictly consistent', () => {
  const rawCsv = fs.readFileSync(CSV_PATH, 'utf8');
  const expectedChecksum = computeCsvChecksum(rawCsv);
  assert.equal(
    preprocessedFaq.sourceChecksum,
    expectedChecksum,
    'chatbot_faq.preprocessed.json checksum must match chatbot_faq.csv (run npm run preprocess:faq)'
  );

  const freshlyBuilt = buildPreprocessedFaqPayload(rawCsv);
  assert.equal(preprocessedFaq.totalEntries, 50);
  assert.equal(freshlyBuilt.totalEntries, 50);
  assert.deepEqual(preprocessedFaq, freshlyBuilt);
});

test('TF-IDF cosine similarity and Damerau-Levenshtein behave mathematically', () => {
  assert.equal(damerauLevenshtein('pasword', 'password'), 1);
  assert.equal(damerauLevenshtein('lgoin', 'login'), 1);
  assert.equal(damerauLevenshtein('cinematografer', 'cinematographer'), 2);

  const v1 = { password: 0.8, forget: 0.6 };
  const v2 = { password: 0.8, forget: 0.6 };
  const v3 = { pizza: 0.8, weather: 0.6 };
  assert.ok(Math.abs(cosineSimilarity(v1, v2) - 1.0) < 1e-6);
  assert.equal(cosineSimilarity(v1, v3), 0);
});

test('All 50 exact FAQ questions match their exact FAQ entry', () => {
  for (const entry of FAQ_ENTRIES) {
    const reply = resolveBotReply(entry.question);
    assert.equal(reply.meta.source, 'faq', `FAQ #${entry.id} (${entry.question}) should match FAQ source`);
    assert.equal(reply.meta.faqId, entry.id, `FAQ #${entry.id} matched wrong ID ${reply.meta.faqId}`);
    assert.equal(reply.text, entry.answer);
    assertConciseReply(reply.text, `FAQ #${entry.id}`);
  }
});

test('All 6 Quick Prompts resolve accurately with expected actions', () => {
  const expectedTopics = [
    ['Create my free page', 'free-page'],
    ['Find film crew', 'crew'],
    ['Casting calls', 'casting'],
    ['Pricing & plans', 'pricing'],
    ['Login / OTP help', 'auth'],
    ['Raise a support ticket', 'ticket'],
  ];

  for (const [prompt, topicId] of expectedTopics) {
    const reply = resolveBotReply(prompt);
    assert.equal(reply.meta.source, 'topic', `Quick prompt "${prompt}" should match topic`);
    assert.equal(reply.meta.topicId, topicId, `Quick prompt "${prompt}" resolved to ${reply.meta.topicId}`);
    assert.ok(reply.actions.length > 0, `Quick prompt "${prompt}" should include navigation/ticket actions`);
    assertConciseReply(reply.text, `Quick prompt "${prompt}"`);
  }
});

test('Paraphrased questions match the correct FAQ or Loopiaz workflow topic', () => {
  const cases = [
    ['Tell me what Loopiaz is for', ['faq:1']],
    ['How do I go back to the home screen?', ['faq:7']],
    ['Where is the navbar located?', ['faq:8']],
    ['Can I open Loopiaz on my smartphone?', ['faq:15']],
    ['Can I browse without signing up?', ['faq:19']],
    ['How do I remove something I posted?', ['faq:24']],
    ['I lost my password, how can I recover it?', ['faq:33']],
    ['How do I sign out of my account?', ['faq:35']],
    ['Why is my screen totally white?', ['faq:37']],
    ['Does reloading the page erase my data?', ['faq:40']],
    ['Can I log in from a different laptop?', ['faq:45']],
    ['How many questions can I ask in one chat?', ['faq:48']],
    ['How much does Creator Pro cost?', ['topic:pricing']],
    ['I need to hire a cinematographer in Bengaluru', ['topic:crew']],
    ['My OTP verification sms is not arriving', ['topic:auth']],
    ['How do I export my personal data?', ['topic:privacy', 'faq:30']],
    ['Who is featured on Filmiaz?', ['topic:films-workspace']],
  ];

  for (const [query, allowed] of cases) {
    const reply = resolveBotReply(query);
    const actual =
      reply.meta.source === 'faq'
        ? `faq:${reply.meta.faqId}`
        : reply.meta.source === 'topic'
          ? `topic:${reply.meta.topicId}`
          : reply.meta.source;
    assert.ok(
      allowed.includes(actual),
      `Paraphrase "${query}" resolved to "${actual}" (score=${reply.meta.score}), expected one of ${JSON.stringify(allowed)}`
    );
    assertConciseReply(reply.text, `Paraphrase "${query}"`);
  }
});

test('Common spelling mistakes are corrected and matched accurately', () => {
  const typoCases = [
    ['I forgt my pasword', 'faq:33'],
    ['How to logot from Loopiaz', 'faq:35'],
    ['Can I uplod files here?', 'faq:27'],
    ['Why am I seeing a blnk pge?', 'faq:37'],
    ['Find a cinematografer', 'topic:crew'],
    ['Check pricng and plns', 'topic:pricing'],
    ['Rase a suport tickt', 'topic:ticket'],
    ['How to delte an entry?', 'faq:24'],
  ];

  for (const [query, expected] of typoCases) {
    const analysis = analyzeQuery(query);
    assert.ok(analysis.corrections.length > 0, `Expected typo correction for "${query}"`);
    const reply = resolveBotReply(query);
    const actual =
      reply.meta.source === 'faq'
        ? `faq:${reply.meta.faqId}`
        : reply.meta.source === 'topic'
          ? `topic:${reply.meta.topicId}`
          : reply.meta.source;
    assert.equal(actual, expected, `Typo query "${query}" resolved to ${actual} instead of ${expected}`);
    assertConciseReply(reply.text, `Typo "${query}"`);
  }
});

test('Similar but different questions resolve to distinct, accurate answers', () => {
  const pairs = [
    ['Where can I find the homepage?', 'faq:6', 'How can I return to the homepage?', 'faq:7'],
    ['Can I use this website on my mobile phone?', 'faq:15', 'Does the website support desktop access?', 'faq:16'],
    ['Does the website support desktop access?', 'faq:16', 'Can I access the website from another computer?', 'faq:45'],
    ['Why is the website loading slowly?', 'faq:36', 'Why am I seeing a blank page?', 'faq:37'],
    ['How do I submit information on the website?', 'faq:21', 'What happens after submitting a form?', 'faq:22'],
    ['Can I edit the information I have submitted?', 'faq:23', 'How do I delete an entry?', 'faq:24'],
    ['How can I search for specific information?', 'faq:28', 'Can I filter the displayed information?', 'faq:29'],
    ['How can I create an account?', 'faq:32', 'Can I change my account details?', 'faq:34'],
    ['Does this website require login?', 'faq:31', 'How can I log out of the website?', 'faq:35'],
    ['What can I ask this chatbot?', 'faq:46', 'Can I ask multiple questions in one conversation?', 'faq:48'],
  ];

  for (const [q1, exp1, q2, exp2] of pairs) {
    const r1 = resolveBotReply(q1);
    const r2 = resolveBotReply(q2);
    const a1 = r1.meta.source === 'faq' ? `faq:${r1.meta.faqId}` : r1.meta.source;
    const a2 = r2.meta.source === 'faq' ? `faq:${r2.meta.faqId}` : r2.meta.source;
    assert.equal(a1, exp1, `Pair left "${q1}" expected ${exp1}, got ${a1}`);
    assert.equal(a2, exp2, `Pair right "${q2}" expected ${exp2}, got ${a2}`);
    assert.notEqual(r1.text, r2.text, `Distinct questions should not return identical answers`);
  }
});

test('Completely unrelated queries are rejected via minimum threshold (no false matches)', () => {
  const unrelated = [
    'What is the weather in Chennai today?',
    'Can I order pizza on this website?',
    'Who won the cricket match yesterday?',
    'Give me a chocolate cake recipe',
    'What is the Bitcoin price right now?',
    'Solve this quadratic equation for x',
    'Book a flight ticket from Bengaluru to Goa',
  ];

  for (const query of unrelated) {
    const reply = resolveBotReply(query);
    assert.equal(
      reply.meta.source,
      'fallback',
      `Unrelated query "${query}" should fall back, got ${JSON.stringify(reply.meta)}`
    );
    assert.ok(
      reply.meta.score < MIN_FAQ_THRESHOLD,
      `Unrelated query "${query}" score ${reply.meta.score} should stay below threshold ${MIN_FAQ_THRESHOLD}`
    );
    assertConciseReply(reply.text, `Unrelated "${query}"`);
  }
});

test('Ambiguous queries return a concise clarification instead of guessing an FAQ', () => {
  const ambiguous = ['help', 'issue', 'problem', 'not working', 'something', 'website', 'info'];

  for (const query of ambiguous) {
    const reply = resolveBotReply(query);
    assert.equal(
      reply.meta.source,
      'clarification',
      `Ambiguous query "${query}" should return clarification, got ${JSON.stringify(reply.meta)}`
    );
    assertConciseReply(reply.text, `Ambiguous "${query}"`);
  }
});

test('Guest-only navigation actions are filtered when user is signed in', () => {
  const guestReply = resolveBotReply('Login / OTP help', { currentUser: null, activeTab: 'home' });
  assert.ok(guestReply.actions.some((a) => a.tab === 'signin'));

  const authedReply = resolveBotReply('Login / OTP help', {
    currentUser: { id: 1, name: 'Asha', email: 'asha@example.com' },
    activeTab: 'studio',
  });
  assert.ok(!authedReply.actions.some((a) => a.tab === 'signin'));
});

test('Every response type enforces the 1-3 short line limit', () => {
  assertConciseReply(buildWelcomeMessage(null).text, 'Guest welcome');
  assertConciseReply(buildWelcomeMessage({ name: 'Lakshmanan M' }).text, 'Signed-in welcome');
  assertConciseReply(resolveBotReply('hello').text, 'Greeting');
  assertConciseReply(resolveBotReply('help').text, 'Clarification');
  assertConciseReply(resolveBotReply('What is the weather in Tokyo?').text, 'Fallback');
  assertConciseReply(buildSupportLimitReply(DEFAULT_SUPPORT_EMAIL), 'Support limit default');
  assertConciseReply(buildSupportLimitReply('custom@loopiaz.com'), 'Support limit custom');

  for (const topic of BOT_TOPICS) {
    assertConciseReply(topic.reply, `Topic ${topic.id}`);
  }
  for (const entry of FAQ_ENTRIES) {
    assertConciseReply(entry.answer, `FAQ #${entry.id}`);
  }
  assert.ok(buildSupportLimitReply().includes(SUPPORT_PHONE));
});

test('Unsupported feature queries, injection payloads, and punctuation-only inputs do not produce misleading answers', () => {
  const mustReject = [
    'Can I get a refund for my plan?',
    'Can I hire a lawyer through Loopiaz?',
    'Is there a mobile app on the Play Store?',
    'Can I change the website language to Hindi?',
    'Does Loopiaz have dark mode?',
    'What is your company address?',
    'Who is the founder of Loopiaz?',
    'Can I sell tickets for my film here?',
    'How do I install the application on my laptop?',
    '???',
    '😀😀😀',
    '<script>alert(1)</script>',
    'DROP TABLE users;',
  ];

  for (const q of mustReject) {
    const reply = resolveBotReply(q);
    assert.ok(
      reply.meta.source === 'fallback' || reply.meta.source === 'clarification',
      `Query "${q}" should fall back or clarify, got ${reply.meta.source} (score=${reply.meta.score})`
    );
    assertConciseReply(reply.text, `Reject "${q}"`);
  }
});

test('Additional paraphrased user queries and oversized inputs behave reliably', () => {
  const valid = [
    ['I want to become a member', 'topic:free-page'],
    ['where can I see crew profiles', 'topic:crew'],
    ['what browsers are supported', 'faq:42'],
    ['i cant login', 'topic:auth'],
    ['otp not received', 'topic:auth'],
    ['is loopiaz free?', 'topic:free-page'],
    ['payment failed on razorpay', 'topic:pricing'],
  ];

  for (const [q, expected] of valid) {
    const reply = resolveBotReply(q);
    const actual =
      reply.meta.source === 'faq'
        ? `faq:${reply.meta.faqId}`
        : reply.meta.source === 'topic'
          ? `topic:${reply.meta.topicId}`
          : reply.meta.source;
    assert.equal(actual, expected, `"${q}" resolved to ${actual} instead of ${expected}`);
    assertConciseReply(reply.text, `Paraphrase "${q}"`);
  }

  // Oversized input is bounded cleanly without throwing or hanging
  const longJunk = Array.from({ length: 2000 }, (_, i) => `junkword${i}`).join(' ');
  const start = performance.now();
  const res = resolveBotReply(longJunk);
  const elapsed = performance.now() - start;
  assert.equal(res.meta.source, 'fallback');
  assert.ok(elapsed < 200, `Expected bounded execution (<200ms), took ${elapsed.toFixed(1)}ms`);
});
