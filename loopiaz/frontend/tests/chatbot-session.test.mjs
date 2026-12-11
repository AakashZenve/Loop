import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SUPPORT_EMAIL,
  MAX_NORMAL_REPLIES,
  buildSupportLimitReply,
  buildWelcomeMessage,
  createChatSessionController,
} from '../src/data/chatSession.js';
import { SUPPORT_PHONE } from '../src/data/nlpEngine.js';

function runTurn(controller, text) {
  const turn = controller.beginUserTurn(text);
  assert.ok(turn, `Expected turn to start for "${text}"`);
  return controller.completeTurn(turn);
}

test('Welcome message does not consume a reply', () => {
  const session = createChatSessionController();
  const snap = session.getSnapshot();
  assert.equal(snap.messages.length, 1);
  assert.equal(snap.messages[0].kind, 'welcome');
  assert.equal(snap.normalRepliesUsed, 0);
  assert.equal(snap.limitReached, false);
});

test('Enforces strict 3 normal replies, then contact-support on 4th, 5th, and subsequent queries', () => {
  const session = createChatSessionController({
    supportEmail: DEFAULT_SUPPORT_EMAIL,
  });

  // 1st, 2nd, 3rd queries -> normal chatbot replies
  const r1 = runTurn(session, 'What is this website about?');
  assert.equal(r1.kind, 'normal');
  assert.equal(session.getSnapshot().normalRepliesUsed, 1);
  assert.equal(session.getSnapshot().limitReached, false);

  const r2 = runTurn(session, 'Pricing & plans');
  assert.equal(r2.kind, 'normal');
  assert.equal(session.getSnapshot().normalRepliesUsed, 2);
  assert.equal(session.getSnapshot().limitReached, false);

  const r3 = runTurn(session, 'How can I create an account?');
  assert.equal(r3.kind, 'normal');
  assert.equal(session.getSnapshot().normalRepliesUsed, MAX_NORMAL_REPLIES);
  assert.equal(session.getSnapshot().limitReached, true);

  const expectedSupportText =
    'I’ve reached the 3-reply limit for this chat. Please contact our support team:\n' +
    'Email: supportloopiaz@zenvevet.com\n' +
    'Phone: +91 90805 00478';

  // 4th query -> exact contact-support response
  const r4 = runTurn(session, 'Find film crew');
  assert.equal(r4.kind, 'support-limit');
  assert.equal(r4.text, expectedSupportText);
  assert.equal(session.getSnapshot().normalRepliesUsed, 3);

  // 5th and 6th queries -> continue receiving contact-support response
  const r5 = runTurn(session, 'Casting calls');
  assert.equal(r5.kind, 'support-limit');
  assert.equal(r5.text, expectedSupportText);

  const r6 = runTurn(session, 'I forgot my password');
  assert.equal(r6.kind, 'support-limit');
  assert.equal(r6.text, expectedSupportText);
  assert.equal(session.getSnapshot().normalRepliesUsed, 3);
});

test('Uses backend-configured support email when available and falls back to supportloopiaz@zenvevet.com', () => {
  // Custom configured email from /api/support/config
  const customEmail = 'care@loopiaz.com';
  const session = createChatSessionController({ supportEmail: customEmail });

  runTurn(session, 'What is this website about?');
  runTurn(session, 'Find film crew');
  runTurn(session, 'Casting calls');

  const limitReply = runTurn(session, 'Pricing & plans');
  assert.equal(limitReply.kind, 'support-limit');
  assert.equal(
    limitReply.text,
    `I’ve reached the 3-reply limit for this chat. Please contact our support team:\nEmail: ${customEmail}\nPhone: ${SUPPORT_PHONE}`
  );
  assert.ok(limitReply.text.includes('+91 90805 00478'));

  // Dynamic update from async backend config load
  session.setContext({ supportEmail: 'helpdesk@loopiaz-prod.in' });
  const nextLimitReply = runTurn(session, 'Login / OTP help');
  assert.ok(nextLimitReply.text.includes('Email: helpdesk@loopiaz-prod.in'));
  assert.ok(nextLimitReply.text.includes('Phone: +91 90805 00478'));

  // Empty/invalid email falls back safely to default placeholder
  assert.ok(buildSupportLimitReply('').includes(`Email: ${DEFAULT_SUPPORT_EMAIL}`));
  assert.ok(buildSupportLimitReply(null).includes(`Email: ${DEFAULT_SUPPORT_EMAIL}`));
  assert.ok(buildSupportLimitReply('not-an-email').includes(`Email: ${DEFAULT_SUPPORT_EMAIL}`));
});

test('Clear Chat resets counter to zero and cancels in-flight async turns cleanly', () => {
  const session = createChatSessionController();

  runTurn(session, 'What is this website about?');
  runTurn(session, 'Find film crew');
  runTurn(session, 'Casting calls');
  const limitMsg = runTurn(session, 'Pricing & plans');
  assert.equal(limitMsg.kind, 'support-limit');

  // Clear Chat resets counter to 0 and restores welcome message
  const resetSnap = session.clearChat();
  assert.equal(resetSnap.normalRepliesUsed, 0);
  assert.equal(resetSnap.limitReached, false);
  assert.equal(resetSnap.messages.length, 1);
  assert.equal(resetSnap.messages[0].kind, 'welcome');

  // User gets 3 fresh normal replies again
  assert.equal(runTurn(session, 'Create my free page').kind, 'normal');
  assert.equal(runTurn(session, 'Find film crew').kind, 'normal');
  assert.equal(runTurn(session, 'Pricing & plans').kind, 'normal');
  assert.equal(runTurn(session, 'Casting calls').kind, 'support-limit');

  // Clear Chat while a turn is mid-flight discards the stale completion
  session.clearChat();
  const pendingTurn = session.beginUserTurn('Find film crew');
  assert.ok(pendingTurn);
  assert.equal(session.getSnapshot().normalRepliesUsed, 1);

  session.clearChat();
  assert.equal(session.getSnapshot().normalRepliesUsed, 0);
  const discarded = session.completeTurn(pendingTurn);
  assert.equal(discarded, null);
  assert.equal(session.getSnapshot().normalRepliesUsed, 0);
  assert.equal(session.getSnapshot().messages.length, 1);
});

test('Rapid repeated submissions cannot bypass the 3-reply limit or slip an extra normal response', () => {
  const session = createChatSessionController();

  // Burst 5 submissions synchronously before the 1st turn finishes
  const t1 = session.beginUserTurn('Query 1');
  assert.ok(t1);
  assert.equal(session.beginUserTurn('Rapid duplicate A'), null);
  assert.equal(session.beginUserTurn('Rapid duplicate B'), null);
  assert.equal(session.beginUserTurn('Rapid duplicate C'), null);
  assert.equal(session.beginUserTurn('Rapid duplicate D'), null);
  assert.equal(session.getSnapshot().normalRepliesUsed, 1);
  assert.equal(session.completeTurn(t1).kind, 'normal');

  // 2nd normal reply
  assert.equal(runTurn(session, 'Query 2').kind, 'normal');
  assert.equal(session.getSnapshot().normalRepliesUsed, 2);

  // Burst at the critical 3 -> 4 boundary
  const t3 = session.beginUserTurn('Query 3');
  assert.ok(t3);
  assert.equal(t3.isLimitReply, false);
  // Any rapid 4th submission while turn 3 is in-flight is blocked
  assert.equal(session.beginUserTurn('Query 4 rapid'), null);
  assert.equal(session.getSnapshot().normalRepliesUsed, 3);
  assert.equal(session.completeTurn(t3).kind, 'normal');

  // Next submission MUST be a support-limit reply, never a 4th normal reply
  const t4 = session.beginUserTurn('Query 4');
  assert.ok(t4);
  assert.equal(t4.isLimitReply, true);
  assert.equal(session.beginUserTurn('Query 5 rapid'), null);
  assert.equal(session.completeTurn(t4).kind, 'support-limit');

  const normalBotCount = session
    .getSnapshot()
    .messages.filter((m) => m.sender === 'bot' && m.kind === 'normal').length;
  assert.equal(normalBotCount, 3);
});

test('Context updates (tab changes, auth updates) do not reset or consume replies', () => {
  const session = createChatSessionController({ activeTab: 'home', currentUser: null });
  runTurn(session, 'What is this website about?');
  runTurn(session, 'Find film crew');
  assert.equal(session.getSnapshot().normalRepliesUsed, 2);

  // Switching pages or updating auth context does NOT reset counter
  session.setContext({ activeTab: 'pricing' });
  session.setContext({ currentUser: { id: 42, name: 'Edwin', email: 'edwin@example.com' } });
  assert.equal(session.getSnapshot().normalRepliesUsed, 2);

  // 3rd reply is normal, 4th triggers support-limit
  assert.equal(runTurn(session, 'Pricing & plans').kind, 'normal');
  assert.equal(runTurn(session, 'Casting calls').kind, 'support-limit');
});

test('Personalized and guest welcome messages stay concise', () => {
  const guest = buildWelcomeMessage(null);
  const signedIn = buildWelcomeMessage({ name: 'Lakshmanan M' });
  assert.ok(guest.text.length <= 150);
  assert.ok(signedIn.text.includes('Hi Lakshmanan!'));
  assert.ok(signedIn.text.length <= 150);
});
