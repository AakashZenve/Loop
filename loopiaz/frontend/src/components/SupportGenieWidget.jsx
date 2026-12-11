import React, { useState, useEffect, useRef } from 'react';
import {
  LifeBuoy,
  Bot,
  MessageSquare,
  X,
  Send,
  Paperclip,
  ArrowUpRight,
  CheckCircle2,
  Mail,
  RotateCcw,
} from 'lucide-react';
import { api } from '../services/api';
import { QUICK_PROMPTS, resolveBotReply } from '../data/supportBotKnowledge';

const DEFAULT_CATEGORIES = [
  'General Enquiries',
  'Account Issues',
  'Login Problems',
  'Payment Issues',
  'OTP Verification Issues',
  'Technical Problems',
  'Profile Issues',
  'Other',
];

const ALLOWED_EXTS = ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'txt'];

function buildWelcomeMessage(currentUser) {
  const firstName = currentUser?.name ? currentUser.name.split(' ')[0] : '';
  return {
    id: 'welcome',
    sender: 'bot',
    text: firstName
      ? `Hi ${firstName}! I'm the Loopiaz Assistant. Ask me about portfolios, crew search, casting, plans, or switch to Support Ticket anytime.`
      : "Hi! I'm the Loopiaz Assistant. Ask me about free portfolio pages, finding crew, casting calls, plans, or switch to Support Ticket for team help.",
    actions: [],
  };
}

/**
 * Floating bottom-right Support & Chat Bot trigger button and drawer
 * that opens and collapses with a macOS-style Genie morph animation.
 */
export default function SupportGenieWidget({
  currentUser,
  activeTab,
  onOpenSupport,
  onNavigate,
  onOpenJoin,
}) {
  const [phase, setPhase] = useState('closed'); // 'closed' | 'opening' | 'open' | 'closing'
  const [mode, setMode] = useState('chat'); // 'chat' | 'ticket'
  const [supportConfig, setSupportConfig] = useState({
    supportEmail: 'supportloopiaz@zenvevet.com',
    categories: DEFAULT_CATEGORIES,
    maxAttachmentMb: 10,
  });

  // Chat Bot state
  const [messages, setMessages] = useState(() => [buildWelcomeMessage(currentUser)]);
  const [chatInput, setChatInput] = useState('');
  const [botTyping, setBotTyping] = useState(false);
  const [showTokens, setShowTokens] = useState(true);

  // Support Ticket state
  const [name, setName] = useState(currentUser?.name || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [category, setCategory] = useState('General Enquiries');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [attachmentError, setAttachmentError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedTicket, setSubmittedTicket] = useState(null);

  const fileInputRef = useRef(null);
  const panelRef = useRef(null);
  const chatEndRef = useRef(null);
  const closeTimerRef = useRef(null);
  const botTimerRef = useRef(null);

  const isVisible = phase !== 'closed';
  const isExpanded = phase === 'opening' || phase === 'open';

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name || '');
      setEmail(currentUser.email || '');
    }
  }, [currentUser]);

  useEffect(() => {
    let active = true;
    api.getSupportConfig().then((cfg) => {
      if (active && cfg) {
        setSupportConfig({
          supportEmail: cfg.supportEmail || 'supportloopiaz@zenvevet.com',
          categories:
            Array.isArray(cfg.categories) && cfg.categories.length > 0
              ? cfg.categories
              : DEFAULT_CATEGORIES,
          maxAttachmentMb: cfg.maxAttachmentMb || 10,
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      if (botTimerRef.current) clearTimeout(botTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (mode === 'chat' && isExpanded) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, botTyping, mode, isExpanded]);

  const openPanel = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPhase('opening');
  };

  const closePanel = () => {
    if (phase === 'closed' || phase === 'closing') return;
    setPhase('closing');
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setPhase('closed');
      closeTimerRef.current = null;
    }, 340);
  };

  const togglePanel = () => {
    if (isExpanded) {
      closePanel();
    } else {
      openPanel();
    }
  };

  useEffect(() => {
    if (!isExpanded) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        closePanel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExpanded, phase]);

  // Hide the floating widget on the dedicated full Support Center page or Sign-In view
  if (activeTab === 'support' || activeTab === 'signin') {
    return null;
  }

  const sendBotMessage = (rawText) => {
    const trimmed = String(rawText || '').trim();
    if (!trimmed || botTyping) return;

    const userMsg = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setChatInput('');
    setBotTyping(true);

    if (botTimerRef.current) clearTimeout(botTimerRef.current);
    botTimerRef.current = setTimeout(() => {
      const reply = resolveBotReply(trimmed, currentUser);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text: reply.text,
          actions: reply.actions || [],
          tokenization: reply.tokenization || null,
          sourcePrompt: trimmed,
        },
      ]);
      setBotTyping(false);
    }, 260);
  };

  const handleChatSubmit = (e) => {
    e.preventDefault();
    sendBotMessage(chatInput);
  };

  const handleResetChat = () => {
    if (botTimerRef.current) clearTimeout(botTimerRef.current);
    setBotTyping(false);
    setMessages([buildWelcomeMessage(currentUser)]);
  };

  const handleBotAction = (action, sourcePrompt) => {
    if (action.type === 'ticket') {
      if (action.category && supportConfig.categories.includes(action.category)) {
        setCategory(action.category);
      }
      const prefill = action.prefillText || sourcePrompt;
      if (prefill) {
        setSubject((prev) => prev || prefill.slice(0, 120));
        setDescription((prev) => prev || prefill);
      }
      setSubmittedTicket(null);
      setMode('ticket');
      return;
    }

    if (action.type === 'join') {
      closePanel();
      if (onOpenJoin) onOpenJoin();
      return;
    }

    if (action.type === 'navigate' && action.tab) {
      closePanel();
      if (onNavigate) onNavigate(action.tab);
    }
  };

  const maxAttachmentBytes = (supportConfig.maxAttachmentMb || 10) * 1024 * 1024;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachmentError('');
    if (!file) return;

    const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
    if (!ALLOWED_EXTS.includes(ext)) {
      setAttachmentError('Allowed files: JPG, PNG, WebP, PDF, or TXT.');
      return;
    }
    if (file.size > maxAttachmentBytes) {
      setAttachmentError(`Attachment must be ${supportConfig.maxAttachmentMb || 10} MB or smaller.`);
      return;
    }
    setAttachment(file);
  };

  const handleTicketSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setSubmittedTicket(null);
    setSubmitting(true);
    try {
      const res = await api.submitSupportTicket({
        name: currentUser ? currentUser.name : name.trim(),
        email: currentUser ? currentUser.email : email.trim(),
        subject: subject.trim(),
        category,
        description: description.trim(),
        attachment,
      });
      setSubmittedTicket(res.ticket);
      setSubject('');
      setDescription('');
      setAttachment(null);
      setAttachmentError('');
    } catch (err) {
      setSubmitError(err.message || 'Unable to submit support request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenFullCenter = () => {
    closePanel();
    if (onOpenSupport) {
      onOpenSupport(category);
    }
  };

  const animationClass =
    phase === 'opening'
      ? 'loopiaz-genie-open'
      : phase === 'closing'
        ? 'loopiaz-genie-close'
        : '';

  return (
    <div className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end pointer-events-none">
      {/* Genie Floating Support & Chat Bot Panel */}
      {isVisible && (
        <div
          id="loopiaz-support-genie-panel"
          ref={panelRef}
          role="dialog"
          aria-modal="false"
          aria-label="Loopiaz Support and Chat Assistant"
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget && phase === 'opening') {
              setPhase('open');
            }
          }}
          className={`loopiaz-genie-panel ${animationClass} pointer-events-auto mb-3.5 w-[calc(100vw-2.5rem)] sm:w-[400px] h-[520px] max-h-[calc(100vh-7.5rem)] flex flex-col rounded-2xl border overflow-hidden shadow-2xl`}
          style={{
            background: 'var(--surface-elevated)',
            borderColor: 'var(--border-color)',
            boxShadow: '0 22px 50px -12px rgba(15, 23, 42, 0.28), 0 8px 24px -6px var(--shadow-color)',
          }}
        >
          {/* Header */}
          <div
            className="px-4 pt-3.5 pb-3 text-white shrink-0 space-y-2.5"
            style={{ backgroundImage: 'var(--button-gradient)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center shrink-0">
                  {mode === 'chat' ? (
                    <Bot className="w-4 h-4 text-white" />
                  ) : (
                    <LifeBuoy className="w-4 h-4 text-white" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold leading-tight truncate">
                    {mode === 'chat' ? 'Loopiaz Assistant' : 'Loopiaz Support'}
                  </h2>
                  <p className="text-[11px] text-white/80 leading-tight truncate">
                    {mode === 'chat' ? 'Instant answers & quick actions' : 'Quick help & ticket desk'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenFullCenter}
                  title="Open Full Support Center"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-semibold text-white transition-colors"
                >
                  <span>Full Center</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={closePanel}
                  aria-label="Close support panel"
                  className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Mode Switcher: Chat Bot | Support Ticket */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/15">
              <button
                type="button"
                onClick={() => setMode('chat')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all ${
                  mode === 'chat'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-white/85 hover:text-white hover:bg-white/10'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chat Bot</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('ticket')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all ${
                  mode === 'ticket'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-white/85 hover:text-white hover:bg-white/10'
                }`}
              >
                <LifeBuoy className="w-3.5 h-3.5" />
                <span>Support Ticket</span>
              </button>
            </div>
          </div>

          {/* Body: Chat Bot Mode */}
          {mode === 'chat' ? (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-gray-500">
                    Quick topics
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowTokens((prev) => !prev)}
                      className="text-[11px] font-medium text-gray-500 hover:text-[var(--primary-text)] transition-colors"
                      title="Toggle live query tokenization breakdown"
                    >
                      {showTokens ? 'Tokens: On' : 'Tokens: Off'}
                    </button>
                    {messages.length > 1 && (
                      <button
                        type="button"
                        onClick={handleResetChat}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 hover:text-[var(--primary-text)] transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Quick Prompt Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendBotMessage(prompt)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors hover:border-[var(--primary-color)] hover:text-[var(--primary-text)]"
                      style={{
                        backgroundColor: 'var(--surface-muted)',
                        borderColor: 'var(--border-color)',
                        color: 'var(--text-color)',
                      }}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {/* Message Thread */}
                <div className="space-y-2.5 pt-1">
                  {messages.map((msg) => {
                    const isUser = msg.sender === 'user';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                            isUser
                              ? 'text-white rounded-br-sm'
                              : 'border rounded-bl-sm'
                          }`}
                          style={
                            isUser
                              ? { backgroundImage: 'var(--button-gradient)' }
                              : {
                                  backgroundColor: 'var(--surface-muted)',
                                  borderColor: 'var(--border-color)',
                                  color: 'var(--text-color)',
                                }
                          }
                        >
                          {msg.text}
                        </div>

                        {!isUser && showTokens && msg.tokenization && msg.tokenization.tokens?.length > 0 && (
                          <div className="mt-1 flex flex-wrap items-center gap-1 max-w-[90%]">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                              Tokens:
                            </span>
                            {msg.tokenization.tokens.map((tok, idx) => {
                              const isMatched = msg.tokenization.matchedTokens?.includes(tok);
                              return (
                                <span
                                  key={`${msg.id}-tok-${idx}`}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-mono border"
                                  style={
                                    isMatched
                                      ? {
                                          backgroundColor: 'rgba(132, 204, 22, 0.14)',
                                          borderColor: 'rgba(132, 204, 22, 0.45)',
                                          color: 'var(--text-color)',
                                        }
                                      : {
                                          backgroundColor: 'var(--surface-muted)',
                                          borderColor: 'var(--border-color)',
                                          color: 'var(--text-color)',
                                        }
                                  }
                                >
                                  {tok}
                                </span>
                              );
                            })}
                            {msg.tokenization.source === 'faq' && msg.tokenization.faqId && (
                              <span className="text-[10px] font-medium text-gray-400">
                                · FAQ #{msg.tokenization.faqId} ({msg.tokenization.confidence}%)
                              </span>
                            )}
                          </div>
                        )}

                        {!isUser && Array.isArray(msg.actions) && msg.actions.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[90%]">
                            {msg.actions.map((action, idx) => (
                              <button
                                key={`${msg.id}-act-${idx}`}
                                type="button"
                                onClick={() => handleBotAction(action, msg.sourcePrompt)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold theme-btn-primary transition-all"
                              >
                                <span>{action.label}</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {botTyping && (
                    <div className="flex items-start">
                      <div
                        className="rounded-2xl rounded-bl-sm border px-3.5 py-2.5 text-xs text-gray-500"
                        style={{
                          backgroundColor: 'var(--surface-muted)',
                          borderColor: 'var(--border-color)',
                        }}
                      >
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" />
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-current animate-bounce"
                            style={{ animationDelay: '120ms' }}
                          />
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-current animate-bounce"
                            style={{ animationDelay: '240ms' }}
                          />
                        </span>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              </div>

              {/* Chat Input Bar */}
              <form
                onSubmit={handleChatSubmit}
                className="p-3 border-t flex items-center gap-2 shrink-0"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask Loopiaz Assistant..."
                  className="flex-1 px-3 py-2 rounded-xl border text-xs"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || botTyping}
                  aria-label="Send message"
                  className="w-9 h-9 rounded-xl theme-btn-primary inline-flex items-center justify-center shrink-0 disabled:opacity-50 transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          ) : (
            /* Body: Support Ticket Mode */
            <div className="flex-1 min-h-0 p-4 overflow-y-auto space-y-3.5 text-sm">
              {submittedTicket ? (
                <div className="py-3 space-y-3">
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1.5">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Ticket {submittedTicket.ticketId} Created</span>
                    </div>
                    <p className="text-xs text-emerald-800 leading-relaxed">
                      Confirmation sent to <strong>{submittedTicket.email}</strong>. Our team will follow up shortly.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSubmittedTicket(null)}
                      className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold theme-btn-primary transition-all"
                    >
                      Send Another Request
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenFullCenter}
                      className="py-2 px-3 rounded-xl text-xs font-semibold border border-gray-200 hover:bg-gray-50 transition-colors"
                    >
                      View Tickets
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleTicketSubmit} className="space-y-3">
                  {submitError && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium"
                    >
                      {submitError}
                    </div>
                  )}

                  {!currentUser && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                          Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Your name"
                          className="w-full px-3 py-2 rounded-xl border text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                          Email *
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full px-3 py-2 rounded-xl border text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                      Topic *
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border text-xs"
                    >
                      {supportConfig.categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                      Subject *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Brief summary of your question or issue"
                      className="w-full px-3 py-2 rounded-xl border text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                      Details *
                    </label>
                    <textarea
                      required
                      rows={3}
                      maxLength={4000}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe what happened or how we can help..."
                      className="w-full px-3 py-2 rounded-xl border text-xs resize-none"
                    />
                  </div>

                  {/* Optional attachment */}
                  <div className="flex items-center justify-between gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf,.txt"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-[var(--primary-text)] transition-colors truncate max-w-[210px]"
                    >
                      <Paperclip className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {attachment ? attachment.name : 'Attach screenshot or PDF'}
                      </span>
                    </button>
                    {attachment && (
                      <button
                        type="button"
                        onClick={() => setAttachment(null)}
                        className="text-[11px] font-semibold text-red-600 hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {attachmentError && (
                    <p className="text-[11px] text-red-600 font-medium">{attachmentError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold theme-btn-primary inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submitting ? 'Sending...' : 'Send Support Request'}</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Footer */}
          <div
            className="px-4 py-2 border-t flex items-center justify-between gap-2 text-[11px] text-gray-500 shrink-0"
            style={{
              backgroundColor: 'var(--surface-muted)',
              borderColor: 'var(--border-color)',
            }}
          >
            <a
              href={`mailto:${supportConfig.supportEmail}`}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--primary-text)] hover:underline truncate"
            >
              <Mail className="w-3 h-3 shrink-0" />
              <span className="truncate">{supportConfig.supportEmail}</span>
            </a>
            <span className="text-[10px] text-gray-400 shrink-0">Esc to close</span>
          </div>
        </div>
      )}

      {/* Floating Bottom-Right Support & Chat Bot Trigger Button */}
      <button
        type="button"
        onClick={togglePanel}
        aria-expanded={isExpanded}
        aria-controls="loopiaz-support-genie-panel"
        aria-label={isExpanded ? 'Close support & chat bot' : 'Open support & chat bot'}
        className="pointer-events-auto group relative inline-flex items-center gap-2.5 h-12 px-4 sm:px-5 rounded-full font-semibold text-sm text-white theme-btn-primary shadow-xl transition-all duration-300 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--primary-color)]"
      >
        <span className="relative flex items-center justify-center w-5 h-5">
          <Bot
            className={`w-5 h-5 transition-all duration-300 ${
              isExpanded ? 'opacity-0 rotate-90 scale-50' : 'opacity-100 rotate-0 scale-100'
            }`}
          />
          <X
            className={`w-5 h-5 absolute inset-0 transition-all duration-300 ${
              isExpanded ? 'opacity-100 rotate-0 scale-100' : 'opacity-0 -rotate-90 scale-50'
            }`}
          />
        </span>
        <span className="tracking-tight">
          {isExpanded ? 'Close' : 'Support'}
        </span>
      </button>
    </div>
  );
}
