import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../services/api';

const DEFAULT_CATEGORIES = [
  'Account Issues',
  'Login Problems',
  'Payment Issues',
  'OTP Verification Issues',
  'Technical Problems',
  'Profile Issues',
  'General Enquiries',
  'Other',
];

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTS = ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'txt'];

const STATUS_BADGE = {
  Open: 'bg-blue-50 text-blue-700 border-blue-200',
  'In Progress': 'bg-amber-50 text-amber-800 border-amber-200',
  'Waiting for User': 'bg-purple-50 text-purple-800 border-purple-200',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Closed: 'bg-gray-100 text-gray-700 border-gray-300',
};

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function SupportPage({
  currentUser,
  initialCategory = 'Account Issues',
  onRequireSignIn,
  onOpenAdminDashboard,
}) {
  const [supportConfig, setSupportConfig] = useState({
    supportEmail: 'supportloopiaz@zenvevet.com',
    categories: DEFAULT_CATEGORIES,
    maxAttachmentMb: 10,
  });

  const [name, setName] = useState(currentUser?.name || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState(
    DEFAULT_CATEGORIES.includes(initialCategory) ? initialCategory : 'Account Issues'
  );
  const [description, setDescription] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [attachmentError, setAttachmentError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedTicket, setSubmittedTicket] = useState(null);

  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [ticketsError, setTicketsError] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [loadingTicketDetail, setLoadingTicketDetail] = useState(false);
  const [ticketDetailError, setTicketDetailError] = useState('');

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.name || '');
      setEmail(currentUser.email || '');
    }
  }, [currentUser]);

  useEffect(() => {
    if (initialCategory && DEFAULT_CATEGORIES.includes(initialCategory)) {
      setCategory(initialCategory);
    }
  }, [initialCategory]);

  useEffect(() => {
    let active = true;
    api.getSupportConfig().then((cfg) => {
      if (active && cfg) {
        setSupportConfig({
          supportEmail: cfg.supportEmail || 'supportloopiaz@zenvevet.com',
          categories: Array.isArray(cfg.categories) && cfg.categories.length > 0 ? cfg.categories : DEFAULT_CATEGORIES,
          maxAttachmentMb: cfg.maxAttachmentMb || 10,
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const loadMyTickets = useCallback(async () => {
    if (!currentUser) {
      setTickets([]);
      return;
    }
    setLoadingTickets(true);
    setTicketsError('');
    try {
      const res = await api.getMySupportTickets();
      setTickets(Array.isArray(res?.tickets) ? res.tickets : []);
    } catch (err) {
      setTicketsError(err.message || 'Unable to load your support requests.');
    } finally {
      setLoadingTickets(false);
    }
  }, [currentUser]);

  useEffect(() => {
    loadMyTickets();
  }, [loadMyTickets]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachmentError('');
    if (!file) return;

    const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
    if (!ALLOWED_EXTS.includes(ext)) {
      setAttachmentError('Unsupported attachment type. Allowed: JPG, JPEG, PNG, WebP, PDF, or TXT.');
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setAttachmentError('Attachment exceeds the 10 MB size limit.');
      return;
    }
    setAttachment(file);
  };

  const handleSubmit = async (e) => {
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
      if (currentUser) {
        await loadMyTickets();
      }
    } catch (err) {
      setSubmitError(err.message || 'Failed to submit support request. Please check your entries.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadAttachment = async (ticket) => {
    setDownloadError('');
    try {
      await api.downloadSupportAttachment(ticket.ticketId, ticket.attachmentName || 'attachment');
    } catch (err) {
      setDownloadError(err.message || 'Could not download attachment.');
    }
  };

  const handleOpenTicket = async (ticket) => {
    setSelectedTicket(ticket);
    setTicketDetailError('');
    setLoadingTicketDetail(true);
    try {
      const res = await api.getSupportTicketDetail(ticket.ticketId);
      if (res?.ticket) {
        setSelectedTicket(res.ticket);
      }
    } catch (err) {
      setTicketDetailError(err.message || 'Unable to refresh ticket details.');
    } finally {
      setLoadingTicketDetail(false);
    }
  };

  return (
    <div className="w-full bg-gray-50/50 min-h-[calc(100vh-80px)] py-10 sm:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <span className="inline-block text-[var(--primary-text)] font-bold text-xs tracking-wider uppercase bg-blue-50 border border-blue-100 px-3 py-1 rounded-full mb-3">
              HELP &amp; SUPPORT CENTER
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold text-gray-950 tracking-tight">
              Loopiaz Support Team
            </h1>
            <p className="text-sm sm:text-base text-gray-600 mt-2 max-w-2xl">
              Need help with your account, studio profile, casting calls, or technical issues? Submit a ticket below or reach us directly.
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl px-5 py-3.5 shadow-xs flex flex-col sm:items-end">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Official Support Email</span>
            <a
              href={`mailto:${supportConfig.supportEmail}`}
              className="text-sm sm:text-base font-bold text-[var(--primary-text)] hover:underline"
            >
              {supportConfig.supportEmail}
            </a>
            {currentUser?.admin && onOpenAdminDashboard && (
              <button
                type="button"
                onClick={onOpenAdminDashboard}
                className="mt-2 text-xs font-semibold theme-btn-secondary px-3 py-1 rounded-lg transition-colors"
              >
                Open Admin Support Console &rarr;
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* Left Column: Support Request Form */}
          <div className="lg:col-span-7 bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-xs">
            <h2 className="text-xl font-bold text-gray-950 mb-1">Submit a Support Request</h2>
            <p className="text-xs sm:text-sm text-gray-500 mb-6">
              You will automatically receive a Ticket ID and confirmation email upon submission.
            </p>

            {submittedTicket && (
              <div role="status" className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm">Support Request Received — {submittedTicket.ticketId}</span>
                </div>
                <p className="text-xs text-emerald-800">
                  Confirmation email sent to <strong>{submittedTicket.email}</strong> and routed to{' '}
                  <strong>{supportConfig.supportEmail}</strong>.
                </p>
              </div>
            )}

            {submitError && (
              <div role="alert" className="mb-6 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium">
                {submitError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1.5">
                    User Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    readOnly={Boolean(currentUser)}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none ${
                      currentUser
                        ? 'bg-gray-50 border-gray-200 text-gray-700 cursor-not-allowed'
                        : 'bg-white border-gray-300 text-gray-900 focus:ring-2 focus:ring-[var(--primary-color)]'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1.5">
                    Registered Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    readOnly={Boolean(currentUser)}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none ${
                      currentUser
                        ? 'bg-gray-50 border-gray-200 text-gray-700 cursor-not-allowed'
                        : 'bg-white border-gray-300 text-gray-900 focus:ring-2 focus:ring-[var(--primary-color)]'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1.5">
                    Support Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 bg-white text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  >
                    {supportConfig.categories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 uppercase mb-1.5">
                    Subject *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Brief summary of the issue"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1.5">
                  Issue Description *
                </label>
                <textarea
                  rows={5}
                  required
                  maxLength={4000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the steps, screen, or error message so our team can help quickly..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 uppercase mb-1.5">
                  Attachment (Optional)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf,.txt"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs sm:text-sm font-medium text-gray-800 transition-colors"
                  >
                    {attachment ? 'Replace Attachment' : 'Choose File'}
                  </button>
                  {attachment ? (
                    <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 text-blue-900 px-3 py-1.5 rounded-lg text-xs">
                      <span className="truncate max-w-[200px] font-medium">{attachment.name}</span>
                      <button
                        type="button"
                        onClick={() => setAttachment(null)}
                        className="text-red-600 hover:text-red-800 font-bold"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-gray-500">
                      JPG, PNG, WebP, PDF, or TXT up to {supportConfig.maxAttachmentMb} MB.
                    </span>
                  )}
                </div>
                {attachmentError && (
                  <p className="mt-1.5 text-xs text-red-600 font-medium">{attachmentError}</p>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto theme-btn-primary text-white font-semibold px-7 py-3 rounded-xl text-sm transition-all shadow-sm active:scale-[0.99] disabled:opacity-50"
                >
                  {submitting ? 'Submitting Request...' : 'Submit Support Request'}
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: User's Ticket History */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-lg font-bold text-gray-950">My Support Tickets</h2>
                  <p className="text-xs text-gray-500">Track status and resolution updates.</p>
                </div>
                {currentUser && (
                  <button
                    type="button"
                    onClick={loadMyTickets}
                    className="text-xs font-medium text-[var(--primary-text)] hover:underline"
                  >
                    Refresh
                  </button>
                )}
              </div>

              {downloadError && (
                <div className="mb-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {downloadError}
                </div>
              )}

              {!currentUser ? (
                <div className="py-6 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200 px-4">
                  <p className="text-sm font-semibold text-gray-800 mb-1">
                    Sign in to view your ticket history
                  </p>
                  <p className="text-xs text-gray-500 mb-4">
                    For security, past tickets and attachments are only visible to the signed-in account owner.
                  </p>
                  <button
                    type="button"
                    onClick={onRequireSignIn}
                    className="bg-gray-950 hover:bg-gray-800 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors"
                  >
                    Sign In
                  </button>
                </div>
              ) : loadingTickets ? (
                <p className="text-xs text-gray-500 py-6 text-center">Loading your support tickets...</p>
              ) : ticketsError ? (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {ticketsError}
                </div>
              ) : tickets.length === 0 ? (
                <p className="text-xs sm:text-sm text-gray-500 py-6 text-center">
                  You have not submitted any support tickets yet.
                </p>
              ) : (
                <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
                  {tickets.map((t) => (
                    <div
                      key={t.ticketId}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenTicket(t)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenTicket(t);
                        }
                      }}
                      className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 hover:bg-white hover:border-gray-300 transition-colors cursor-pointer space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-mono font-bold text-[var(--primary-text)]">{t.ticketId}</span>
                          <h3 className="text-sm font-bold text-gray-950 leading-snug">{t.subject}</h3>
                        </div>
                        <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 ${STATUS_BADGE[t.status] || STATUS_BADGE.Open}`}>
                          {t.status}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-gray-500">{t.category}</p>
                      <p className="text-xs text-gray-700 whitespace-pre-line line-clamp-2">{t.description}</p>
                      {t.hasAttachment && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadAttachment(t);
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary-text)] hover:underline pt-1"
                        >
                          <span>📎 Download {t.attachmentName || 'Attachment'}</span>
                        </button>
                      )}
                      <div className="pt-2 border-t border-gray-200/80 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-gray-500">
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          <span>Created: {formatDate(t.createdAt)}</span>
                          {t.resolvedAt && <span>Resolved: {formatDate(t.resolvedAt)}</span>}
                        </div>
                        <span className="font-semibold text-[var(--primary-text)]">View details &rarr;</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

        </div>
      </div>

      {selectedTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSelectedTicket(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ticket-detail-title"
        >
          <div
            className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-mono font-bold text-[var(--primary-text)]">
                    {selectedTicket.ticketId}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                      STATUS_BADGE[selectedTicket.status] || STATUS_BADGE.Open
                    }`}
                  >
                    {selectedTicket.status}
                  </span>
                </div>
                <h2 id="ticket-detail-title" className="text-lg font-bold text-gray-950">
                  {selectedTicket.subject}
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">{selectedTicket.category}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="text-gray-400 hover:text-gray-700 text-lg font-bold px-2 py-1 rounded-lg"
                aria-label="Close ticket details"
              >
                ✕
              </button>
            </div>

            {loadingTicketDetail && (
              <p className="text-xs text-gray-500">Refreshing ticket details...</p>
            )}
            {ticketDetailError && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                {ticketDetailError}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">Description</h3>
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-800 whitespace-pre-line">
                {selectedTicket.description}
              </div>
            </div>

            {selectedTicket.hasAttachment && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1.5">Attachment</h3>
                <button
                  type="button"
                  onClick={() => handleDownloadAttachment(selectedTicket)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary-text)] hover:underline"
                >
                  <span>📎 Download {selectedTicket.attachmentName || 'Attachment'}</span>
                </button>
              </div>
            )}

            <div className="space-y-2 border-t border-gray-100 pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Status &amp; Response History
              </h3>
              <ul className="space-y-1.5 text-xs text-gray-600">
                <li>
                  <span className="font-semibold text-gray-800">Submitted:</span> {formatDate(selectedTicket.createdAt)}
                </li>
                {selectedTicket.updatedAt && (
                  <li>
                    <span className="font-semibold text-gray-800">Last Updated:</span>{' '}
                    {formatDate(selectedTicket.updatedAt)}
                  </li>
                )}
                {selectedTicket.resolvedAt && (
                  <li>
                    <span className="font-semibold text-gray-800">Resolved:</span>{' '}
                    {formatDate(selectedTicket.resolvedAt)}
                  </li>
                )}
                <li>
                  <span className="font-semibold text-gray-800">Current Status:</span> {selectedTicket.status}
                </li>
              </ul>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-gray-800 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
