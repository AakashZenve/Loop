/**
 * Deterministic, race-safe chat session manager for the Loopiaz Support Genie widget.
 * Enforces the strict 3-normal-reply conversation limit, handles Clear Chat resets,
 * preserves state across panel close/reopen and Chat/Ticket mode switches,
 * and prevents rapid repeated submissions from bypassing the limit.
 */
import {
  DEFAULT_SUPPORT_EMAIL,
  MAX_NORMAL_REPLIES,
  buildSupportLimitReply,
  enforceConciseReply,
} from './nlpEngine.js';
import { resolveBotReply } from './supportBotKnowledge.js';

export { DEFAULT_SUPPORT_EMAIL, MAX_NORMAL_REPLIES, buildSupportLimitReply };

export function buildWelcomeMessage(currentUser) {
  const firstName = currentUser?.name ? String(currentUser.name).trim().split(/\s+/)[0] : '';
  const text = firstName
    ? `Hi ${firstName}! I'm the Loopiaz Assistant. Ask about portfolios, crew search, casting, or plans.`
    : "Hi! I'm the Loopiaz Assistant. Ask about free pages, finding crew, casting calls, or plans.";

  return {
    id: 'welcome',
    sender: 'bot',
    kind: 'welcome',
    text: enforceConciseReply(text),
    actions: [],
  };
}

/**
 * Creates a synchronous, race-safe chat session controller.
 * - Welcome message does NOT count as a reply.
 * - User messages, typing indicators, and ticket submissions do NOT count as replies.
 * - First 3 user queries receive normal NLP replies.
 * - 4th and all subsequent queries receive the exact contact-support limit response.
 * - Rapid repeated submissions while a reply is in-flight are ignored synchronously.
 * - Closing/reopening or switching Chat/Ticket mode does NOT reset the counter.
 * - Only explicit clearChat() resets the counter to zero and cancels pending turns.
 */
export function createChatSessionController({
  currentUser = null,
  activeTab = 'home',
  supportEmail = DEFAULT_SUPPORT_EMAIL,
  replyResolver = resolveBotReply,
} = {}) {
  let _currentUser = currentUser;
  let _activeTab = activeTab;
  let _supportEmail = supportEmail || DEFAULT_SUPPORT_EMAIL;

  let normalRepliesUsed = 0;
  let inFlight = false;
  let epoch = 0;
  let nextSeq = 1;
  let messages = [buildWelcomeMessage(_currentUser)];

  function setContext({ currentUser: user, activeTab: tab, supportEmail: email } = {}) {
    if (user !== undefined) _currentUser = user;
    if (tab !== undefined) _activeTab = tab;
    if (email !== undefined) _supportEmail = email || DEFAULT_SUPPORT_EMAIL;
  }

  function getSnapshot() {
    return {
      messages: [...messages],
      normalRepliesUsed,
      limitReached: normalRepliesUsed >= MAX_NORMAL_REPLIES,
      inFlight,
      epoch,
    };
  }

  /**
   * Synchronously validates and begins a user turn, reserving the reply slot
   * BEFORE any async delay so rapid repeated clicks cannot bypass the 3-reply cap.
   * Returns a turn token to complete later via completeTurn(turn), or null if rejected.
   */
  function beginUserTurn(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed || inFlight) {
      return null;
    }

    inFlight = true;
    const turnEpoch = epoch;
    const isLimitReply = normalRepliesUsed >= MAX_NORMAL_REPLIES;

    if (!isLimitReply) {
      normalRepliesUsed += 1;
    }

    const userMsg = {
      id: `u-${turnEpoch}-${nextSeq++}`,
      sender: 'user',
      kind: 'user',
      text: trimmed,
    };
    messages = [...messages, userMsg];

    return {
      epoch: turnEpoch,
      trimmed,
      isLimitReply,
      userMsg,
    };
  }

  /**
   * Completes a previously started turn. If Clear Chat ran before completion,
   * the stale turn is safely discarded without mutating state.
   */
  function completeTurn(turn) {
    if (!turn || turn.epoch !== epoch) {
      return null;
    }

    let botMsg;
    if (turn.isLimitReply) {
      botMsg = {
        id: `b-${turn.epoch}-${nextSeq++}`,
        sender: 'bot',
        kind: 'support-limit',
        text: enforceConciseReply(buildSupportLimitReply(_supportEmail)),
        supportEmail:
          typeof _supportEmail === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(_supportEmail.trim())
            ? _supportEmail.trim()
            : DEFAULT_SUPPORT_EMAIL,
        actions: [
          {
            type: 'ticket',
            label: 'Open Support Ticket',
            category: 'General Enquiries',
            prefillText: turn.trimmed,
          },
          {
            type: 'reset',
            label: 'Refresh Chat',
          },
        ],
        sourcePrompt: turn.trimmed,
      };
    } else {
      const reply = replyResolver(turn.trimmed, {
        currentUser: _currentUser,
        activeTab: _activeTab,
      });
      botMsg = {
        id: `b-${turn.epoch}-${nextSeq++}`,
        sender: 'bot',
        kind: 'normal',
        text: enforceConciseReply(reply.text),
        actions: reply.actions || [],
        meta: reply.meta || null,
        sourcePrompt: turn.trimmed,
      };
    }

    messages = [...messages, botMsg];
    inFlight = false;
    return botMsg;
  }

  /**
   * Explicit Clear Chat / Reset Chat action:
   * resets reply counter to 0, invalidates any in-flight async reply,
   * and restores the initial welcome message.
   */
  function clearChat(userOverride) {
    if (userOverride !== undefined) {
      _currentUser = userOverride;
    }
    epoch += 1;
    normalRepliesUsed = 0;
    inFlight = false;
    messages = [buildWelcomeMessage(_currentUser)];
    return getSnapshot();
  }

  return {
    setContext,
    getSnapshot,
    beginUserTurn,
    completeTurn,
    clearChat,
  };
}
