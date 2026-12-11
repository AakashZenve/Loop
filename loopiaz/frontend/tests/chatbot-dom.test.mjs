import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { JSDOM } from 'jsdom';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WIDGET_PATH = path.resolve(__dirname, '../src/components/SupportGenieWidget.jsx');
const ROOT_DIR = path.resolve(__dirname, '..');

function setupDom() {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:5173/',
    pretendToBeVisual: true,
  });

  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.Element = dom.window.Element;
  globalThis.Node = dom.window.Node;
  globalThis.Event = dom.window.Event;
  globalThis.CustomEvent = dom.window.CustomEvent;
  globalThis.FormData = dom.window.FormData;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;

  if (!dom.window.HTMLElement.prototype.scrollIntoView) {
    dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  }

  return dom;
}

async function waitMs(ms) {
  await new Promise((r) => setTimeout(r, ms));
}

test('Real DOM E2E: 3-reply limit, rapid-click protection, close/reopen, mode switch, ticket submit, and Refresh/Clear Chat reset', async () => {
  const dom = setupDom();
  const originalFetch = globalThis.fetch;

  const ticketPayloads = [];
  globalThis.fetch = async (url, options = {}) => {
    const u = String(url);
    if (u.endsWith('/api/support/config')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          supportEmail: 'support@loopiaz-test.com',
          categories: ['General Enquiries', 'Account Issues', 'Technical Problems'],
          maxAttachmentMb: 10,
        }),
      };
    }
    if (u.endsWith('/api/support/tickets')) {
      ticketPayloads.push({ method: options.method, body: options.body });
      return {
        ok: true,
        status: 201,
        json: async () => ({
          success: true,
          ticket: {
            ticketId: 'LPZ-20261211-DOM001',
            email: 'tester@example.com',
            status: 'Open',
          },
        }),
      };
    }
    return { ok: false, status: 404, json: async () => ({ error: 'Not found' }) };
  };

  const outFileExt = path.resolve(ROOT_DIR, `node_modules/.tmp-dom-ext-${Date.now()}.mjs`);
  await esbuild.build({
    entryPoints: [WIDGET_PATH],
    outfile: outFileExt,
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    define: {
      'import.meta.env.VITE_BACKEND_ORIGIN': '"http://localhost:8080"',
      'import.meta.env.DEV': 'false',
    },
  });

  let root = null;
  try {
    const React = (await import('react')).default;
    const { act } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const mod = await import(`file://${outFileExt.replace(/\\/g, '/')}?t=${Date.now()}`);
    const SupportGenieWidget = mod.default;

    const container = document.getElementById('root');
    root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(SupportGenieWidget, {
          currentUser: null,
          activeTab: 'home',
          onOpenSupport: () => {},
          onNavigate: () => {},
          onOpenJoin: () => {},
        })
      );
    });
    // Allow useEffect getSupportConfig to resolve
    await act(async () => {
      await waitMs(20);
    });

    // 1. Open widget
    const openBtn = document.querySelector('button[aria-label="Open support & chat bot"]');
    assert.ok(openBtn, 'Floating Support button should render');
    await act(async () => {
      openBtn.click();
    });

    const panel = () => document.getElementById('loopiaz-support-genie-panel');
    assert.ok(panel(), 'Support Genie panel should open');

    const getInput = () => panel().querySelector('input[placeholder="Ask Loopiaz Assistant..."]');
    const getForm = () => getInput().closest('form');
    const getBotBubbles = () =>
      Array.from(panel().querySelectorAll('div.rounded-2xl')).filter(
        (el) => el.closest('.items-start') && !el.querySelector('.animate-bounce')
      );

    function setNativeInput(el, value) {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, value);
      el.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    }

    async function submitQuery(text) {
      await act(async () => {
        setNativeInput(getInput(), text);
      });
      await act(async () => {
        getForm().dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
      });
      // Wait past the 220ms typing delay
      await act(async () => {
        await waitMs(280);
      });
    }

    // Welcome message only (does not consume a reply)
    assert.equal(getBotBubbles().length, 1);

    // 2. Query 1 -> normal reply
    await submitQuery('What is this website about?');
    assert.equal(getBotBubbles().length, 2);
    assert.ok(getBotBubbles()[1].textContent.includes('Loopiaz'));

    // 3. Close and reopen widget -> history & counter preserved
    await act(async () => {
      panel().querySelector('button[aria-label="Close support panel"]').click();
      await waitMs(380);
    });
    assert.equal(panel(), null, 'Panel should close after animation');

    await act(async () => {
      document.querySelector('button[aria-label="Open support & chat bot"]').click();
    });
    assert.ok(panel(), 'Panel should reopen');
    assert.equal(getBotBubbles().length, 2, 'Query 1 + reply must persist after close/reopen');

    // 4. Switch to Support Ticket mode, submit a real ticket, switch back -> counter preserved
    const ticketTabBtn = Array.from(panel().querySelectorAll('button')).find((b) =>
      b.textContent.includes('Support Ticket')
    );
    await act(async () => {
      ticketTabBtn.click();
    });
    const nameIn = panel().querySelector('input[placeholder="Your name"]');
    const emailIn = panel().querySelector('input[placeholder="you@example.com"]');
    const subjIn = panel().querySelector('input[placeholder="Brief summary of your question or issue"]');
    const descIn = panel().querySelector('textarea');
    await act(async () => {
      setNativeInput(nameIn, 'Tester');
      setNativeInput(emailIn, 'tester@example.com');
      setNativeInput(subjIn, 'Audio issue');
      const taSetter = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value').set;
      taSetter.call(descIn, 'Cannot play showreel.');
      descIn.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    });
    await act(async () => {
      panel().querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
      await waitMs(20);
    });
    assert.equal(ticketPayloads.length, 1, 'Ticket submission should POST to /api/support/tickets');
    assert.ok(panel().textContent.includes('Ticket LPZ-20261211-DOM001 Created'));

    const chatTabBtn = Array.from(panel().querySelectorAll('button')).find((b) =>
      b.textContent.includes('Chat Bot')
    );
    await act(async () => {
      chatTabBtn.click();
    });
    assert.equal(getBotBubbles().length, 2, 'Ticket submission must not consume or reset chat');

    // 5. Rapid burst on Query 2: submit twice before 220ms finishes -> only ONE reply emitted
    await act(async () => {
      setNativeInput(getInput(), 'I forgt my pasword');
    });
    await act(async () => {
      getForm().dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
      setNativeInput(getInput(), 'Rapid burst duplicate');
      getForm().dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }));
    });
    await act(async () => {
      await waitMs(280);
    });
    assert.equal(getBotBubbles().length, 3, 'Rapid duplicate submission must be ignored');

    // 6. Query 3 -> 3rd normal reply
    await submitQuery('Pricing & plans');
    assert.equal(getBotBubbles().length, 4);
    assert.ok(getBotBubbles()[3].textContent.includes('Creator Pro'));

    // 7. Query 4 -> exact contact-support response with backend-configured email & exact phone
    await submitQuery('Find film crew');
    assert.equal(getBotBubbles().length, 5);
    const limitText4 = getBotBubbles()[4].textContent;
    assert.ok(limitText4.includes('I’ve reached the 3-reply limit for this chat. Please contact our support team:'));
    assert.ok(limitText4.includes('Email: support@loopiaz-test.com'));
    assert.ok(limitText4.includes('Phone: +91 90805 00478'));

    // 8. Query 5 -> continues receiving contact-support response
    await submitQuery('Casting calls');
    assert.equal(getBotBubbles().length, 6);
    assert.ok(getBotBubbles()[5].textContent.includes('I’ve reached the 3-reply limit for this chat.'));

    // 9. Click header Refresh button -> resets conversation & counter to 0
    const refreshBtn = panel().querySelector('button[aria-label="Refresh chat"]');
    assert.ok(refreshBtn, 'Header Refresh button must exist');
    await act(async () => {
      refreshBtn.click();
    });
    assert.equal(getBotBubbles().length, 1, 'Refresh must reset thread to welcome message only');

    // 10. After Refresh, user gets 3 normal replies again
    await submitQuery('How can I log out of the website?');
    assert.equal(getBotBubbles().length, 2);
    assert.ok(getBotBubbles()[1].textContent.includes('Sign out'));

    // 11. Click Clear Chat button -> resets thread again
    const clearBtn = panel().querySelector('button[aria-label="Clear Chat"]');
    assert.ok(clearBtn, 'Clear Chat button must exist');
    await act(async () => {
      clearBtn.click();
    });
    assert.equal(getBotBubbles().length, 1);
  } finally {
    if (root) {
      const { act } = await import('react');
      await act(async () => {
        root.unmount();
      });
    }
    if (fs.existsSync(outFileExt)) fs.unlinkSync(outFileExt);
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});
