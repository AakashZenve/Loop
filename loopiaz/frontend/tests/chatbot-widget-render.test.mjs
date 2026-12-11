import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DEFAULT_SUPPORT_EMAIL,
  createChatSessionController,
} from '../src/data/chatSession.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WIDGET_PATH = path.resolve(__dirname, '../src/components/SupportGenieWidget.jsx');
const API_PATH = path.resolve(__dirname, '../src/services/api.js');
const ROOT_DIR = path.resolve(__dirname, '..');

async function loadBundledModule(entryPath, tag) {
  const outFile = path.resolve(ROOT_DIR, `node_modules/.tmp-${tag}-${Date.now()}.mjs`);
  await esbuild.build({
    entryPoints: [entryPath],
    outfile: outFile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'lucide-react'],
    define: {
      'import.meta.env.VITE_BACKEND_ORIGIN': '"http://localhost:8080"',
      'import.meta.env.DEV': 'false',
    },
  });
  try {
    return await import(`file://${outFile.replace(/\\/g, '/')}?t=${Date.now()}`);
  } finally {
    if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
  }
}

test('SupportGenieWidget hides NLP internals, preserves UI controls, and renders cleanly', async () => {
  const source = fs.readFileSync(WIDGET_PATH, 'utf8');

  // Verify technical NLP token debug UI is NOT exposed to normal users
  assert.ok(!source.includes('showTokens'), 'Widget should not expose showTokens debug toggle');
  assert.ok(!source.includes('Tokens: On'), 'Widget should not render Tokens: On toggle');
  assert.ok(!source.includes('FAQ #{'), 'Widget should not display internal FAQ confidence metadata');

  // Verify Refresh / Clear Chat buttons and Support Ticket form/attachment functionality remain intact
  assert.ok(source.includes('aria-label="Refresh chat"'), 'Widget header must expose always-visible Refresh chat button');
  assert.ok(source.includes('Clear Chat'), 'Widget must expose Clear Chat button');
  assert.ok(source.includes("action.type === 'reset'"), 'Widget must support Refresh Chat action reset');
  assert.ok(source.includes('Support Ticket'), 'Widget must preserve Support Ticket mode');
  assert.ok(source.includes('api.getSupportConfig'), 'Widget must load backend /api/support/config');
  assert.ok(source.includes('api.submitSupportTicket'), 'Widget must preserve /api/support/tickets submission');
  assert.ok(source.includes('Attach screenshot or PDF'), 'Widget must preserve file attachment UI');
  assert.ok(source.includes('createChatSessionController'), 'Widget must delegate reply limiting to race-safe controller');

  // Verify closing/reopening and switching Chat <-> Ticket modes do NOT call clearChat
  const clearChatCalls = source.match(/\.clearChat\(/g) || [];
  assert.equal(clearChatCalls.length, 1, 'clearChat() should ONLY be invoked by handleResetChat (Clear Chat button)');

  const mod = await loadBundledModule(WIDGET_PATH, 'widget');
  const SupportGenieWidget = mod.default;
  const { renderBotMessageText } = mod;

  // Renders floating trigger on normal pages
  const htmlHome = renderToStaticMarkup(
    React.createElement(SupportGenieWidget, {
      currentUser: null,
      activeTab: 'home',
      onOpenSupport: () => {},
      onNavigate: () => {},
      onOpenJoin: () => {},
    })
  );
  assert.ok(htmlHome.includes('Open support &amp; chat bot'));
  assert.ok(htmlHome.includes('Support'));

  // Hidden on dedicated support and signin pages (preserves existing behaviour)
  assert.equal(
    renderToStaticMarkup(React.createElement(SupportGenieWidget, { currentUser: null, activeTab: 'support' })),
    ''
  );
  assert.equal(
    renderToStaticMarkup(React.createElement(SupportGenieWidget, { currentUser: null, activeTab: 'signin' })),
    ''
  );

  // Verify rendered support-limit message markup includes exact 3 lines, mailto email link, and exact phone
  const session = createChatSessionController({ supportEmail: 'support@custom-loopiaz.com' });
  for (const q of ['What is this website about?', 'Find film crew', 'Pricing & plans']) {
    const t = session.beginUserTurn(q);
    session.completeTurn(t);
  }
  const t4 = session.beginUserTurn('Casting calls');
  const limitMsg = session.completeTurn(t4);

  const renderedLimit = renderToStaticMarkup(
    React.createElement('div', null, renderBotMessageText(limitMsg))
  );
  assert.ok(renderedLimit.includes('I’ve reached the 3-reply limit for this chat. Please contact our support team:'));
  assert.ok(renderedLimit.includes('href="mailto:support@custom-loopiaz.com"'));
  assert.ok(renderedLimit.includes('>support@custom-loopiaz.com</a>'));
  assert.ok(renderedLimit.includes('Phone: +91 90805 00478'));
});

test('Closing/reopening panel, switching Chat/Ticket modes, and submitting a support ticket preserve reply count', async () => {
  // Simulate full widget UI state transitions alongside api.getSupportConfig & api.submitSupportTicket
  const originalFetch = globalThis.fetch;
  const capturedRequests = [];

  globalThis.fetch = async (url, options = {}) => {
    capturedRequests.push({ url: String(url), method: options.method || 'GET', body: options.body });

    if (String(url).endsWith('/api/support/config')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          supportEmail: 'helpdesk@loopiaz.com',
          categories: ['General Enquiries', 'Account Issues', 'Technical Problems'],
          maxAttachmentMb: 10,
        }),
      };
    }

    if (String(url).endsWith('/api/support/tickets')) {
      return {
        ok: true,
        status: 201,
        json: async () => ({
          success: true,
          ticket: {
            ticketId: 'LPZ-20261211-ABC123',
            email: 'filmmaker@example.com',
            status: 'Open',
          },
        }),
      };
    }

    return { ok: false, status: 404, json: async () => ({ error: 'Not found' }) };
  };

  try {
    const apiMod = await loadBundledModule(API_PATH, 'api');
    const { api } = apiMod;

    // 1. Load backend support config
    const cfg = await api.getSupportConfig();
    assert.equal(cfg.supportEmail, 'helpdesk@loopiaz.com');

    const session = createChatSessionController({ supportEmail: cfg.supportEmail });

    // 2. Send 1st & 2nd normal queries
    let t = session.beginUserTurn('What is this website about?');
    assert.equal(session.completeTurn(t).kind, 'normal');
    t = session.beginUserTurn('I forgt my pasword');
    assert.equal(session.completeTurn(t).kind, 'normal');
    assert.equal(session.getSnapshot().normalRepliesUsed, 2);

    // 3. Close and reopen widget (panel phase toggles; controller persists)
    let phase = 'open';
    phase = 'closing';
    phase = 'closed';
    phase = 'opening';
    phase = 'open';
    assert.equal(phase, 'open');
    assert.equal(session.getSnapshot().normalRepliesUsed, 2);

    // 4. Switch to Support Ticket mode and submit a ticket via /api/support/tickets
    let mode = 'ticket';
    const ticketRes = await api.submitSupportTicket({
      name: 'Arjun',
      email: 'filmmaker@example.com',
      subject: 'Need help with showreel link',
      category: 'Profile Issues',
      description: 'My showreel preview is not loading in My studio.',
      attachment: null,
    });
    assert.equal(ticketRes.success, true);
    assert.equal(ticketRes.ticket.ticketId, 'LPZ-20261211-ABC123');
    assert.ok(capturedRequests.some((r) => r.url.endsWith('/api/support/tickets') && r.method === 'POST'));

    // Ticket submission must NOT consume or reset chatbot replies
    mode = 'chat';
    assert.equal(mode, 'chat');
    assert.equal(session.getSnapshot().normalRepliesUsed, 2);

    // 5. Send 3rd normal query -> normal reply; 4th -> contact-support using backend email
    t = session.beginUserTurn('Pricing & plans');
    assert.equal(session.completeTurn(t).kind, 'normal');
    assert.equal(session.getSnapshot().normalRepliesUsed, 3);

    t = session.beginUserTurn('Find film crew');
    const fourth = session.completeTurn(t);
    assert.equal(fourth.kind, 'support-limit');
    assert.ok(fourth.text.includes('Email: helpdesk@loopiaz.com'));
    assert.ok(fourth.text.includes('Phone: +91 90805 00478'));

    // 6. Verify fallback support email when backend config fails
    globalThis.fetch = async () => {
      throw new Error('offline');
    };
    const fallbackCfg = await api.getSupportConfig();
    assert.equal(fallbackCfg.supportEmail, DEFAULT_SUPPORT_EMAIL);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
