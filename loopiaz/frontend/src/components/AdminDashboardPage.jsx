import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import AdminPrivacyTab from './AdminPrivacyTab';

const TICKET_STATUSES = ['Open', 'In Progress', 'Waiting for User', 'Resolved', 'Closed'];

const STATUS_BADGE = {
  Open: 'bg-blue-50 text-blue-700 border-blue-200',
  'In Progress': 'bg-amber-50 text-amber-800 border-amber-200',
  'Waiting for User': 'bg-purple-50 text-purple-800 border-purple-200',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Closed: 'bg-gray-100 text-gray-700 border-gray-300',
};

const EMAIL_STATUS_BADGE = {
  SENT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SENT_STAGING: 'bg-teal-50 text-teal-800 border-teal-200',
  QUEUED: 'bg-blue-50 text-blue-700 border-blue-200',
  RETRY_SCHEDULED: 'bg-amber-50 text-amber-800 border-amber-200',
  FAILED: 'bg-red-50 text-red-700 border-red-200',
  NOT_SENT: 'bg-gray-100 text-gray-600 border-gray-200',
};

function fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function AdminDashboardPage({ currentUser }) {
  const [activeTab, setActiveTab] = useState('tickets'); // 'tickets' | 'welcome' | 'emails'
  const [overview, setOverview] = useState(null);

  const [tickets, setTickets] = useState([]);
  const [ticketQuery, setTicketQuery] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState('ALL');
  const [ticketEdits, setTicketEdits] = useState({}); // ticketId -> { status, internalNotes }
  const [savingTicketId, setSavingTicketId] = useState(null);

  const [welcomeRows, setWelcomeRows] = useState([]);
  const [welcomeQuery, setWelcomeQuery] = useState('');

  const [emailLogs, setEmailLogs] = useState([]);
  const [emailQuery, setEmailQuery] = useState('');
  const [emailTypeFilter, setEmailTypeFilter] = useState('ALL');
  const [emailStatusFilter, setEmailStatusFilter] = useState('ALL');
  const [retryingId, setRetryingId] = useState(null);
  const [previewEmail, setPreviewEmail] = useState(null);
  const [securitySummary, setSecuritySummary] = useState(null);
  const [securityEvents, setSecurityEvents] = useState([]);

  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    if (!currentUser?.admin) return;
    setLoading(true);
    setError('');
    try {
      const [ovRes, tRes, wRes, eRes, secRes] = await Promise.all([
        api.getAdminOverview(),
        api.getAdminTickets({ q: ticketQuery, status: ticketStatusFilter }),
        api.getAdminWelcomeStatus(welcomeQuery),
        api.getAdminEmailLogs({ q: emailQuery, type: emailTypeFilter, status: emailStatusFilter }),
        api.getAdminSecurityOverview().catch(() => null),
      ]);
      setOverview(ovRes?.overview || null);
      const tList = Array.isArray(tRes?.tickets) ? tRes.tickets : [];
      setTickets(tList);
      const nextEdits = {};
      for (const t of tList) {
        nextEdits[t.ticketId] = { status: t.status, internalNotes: t.internalNotes || '' };
      }
      setTicketEdits(nextEdits);
      setWelcomeRows(Array.isArray(wRes?.users) ? wRes.users : []);
      setEmailLogs(Array.isArray(eRes?.emails) ? eRes.emails : []);
      if (secRes?.success) {
        setSecuritySummary(secRes.summary || null);
        setSecurityEvents(Array.isArray(secRes.events) ? secRes.events : []);
      }
    } catch (err) {
      setError(err.message || 'Unable to load admin console data.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, ticketQuery, ticketStatusFilter, welcomeQuery, emailQuery, emailTypeFilter, emailStatusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!currentUser?.admin) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-gray-950 mb-2">Administrator Access Required</h1>
        <p className="text-sm text-gray-600">
          Please sign in with an administrator account to manage emails and support tickets.
        </p>
      </div>
    );
  }

  const handleSaveTicket = async (ticketId) => {
    const edit = ticketEdits[ticketId];
    if (!edit) return;
    setSavingTicketId(ticketId);
    setError('');
    setNotice('');
    try {
      await api.updateAdminTicket(ticketId, edit);
      setNotice(`Ticket ${ticketId} updated.`);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Failed to update ticket.');
    } finally {
      setSavingTicketId(null);
    }
  };

  const handleRetryEmail = async (emailId) => {
    setRetryingId(emailId);
    setError('');
    setNotice('');
    try {
      const res = await api.retryAdminEmail(emailId);
      setNotice(res?.message || 'Retry attempted.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Retry failed.');
    } finally {
      setRetryingId(null);
    }
  };

  const handleInspectEmail = async (emailId) => {
    setError('');
    try {
      const res = await api.getAdminEmailDetail(emailId);
      if (res?.email) setPreviewEmail(res.email);
    } catch (err) {
      setError(err.message || 'Could not load email preview.');
    }
  };

  const handleDownloadAttachment = async (ticket) => {
    setError('');
    try {
      await api.downloadSupportAttachment(ticket.ticketId, ticket.attachmentName || 'attachment');
    } catch (err) {
      setError(err.message || 'Could not download attachment.');
    }
  };

  return (
    <div className="w-full bg-gray-50/60 min-h-[calc(100vh-80px)] py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <span className="inline-block theme-btn-accent text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full mb-2">
              ADMINISTRATION CONSOLE
            </span>
            <h1 className="text-3xl font-bold text-gray-950 tracking-tight">
              Email Management &amp; Support Desk
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Monitor welcome email deliveries, inspect failed attempts, retry queues, and resolve support tickets.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="self-start sm:self-end px-4 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs sm:text-sm font-medium text-gray-800"
          >
            {loading ? 'Refreshing...' : 'Refresh Data'}
          </button>
        </div>

        {/* Metrics */}
        {overview && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-[11px] font-semibold uppercase text-gray-400">Total Users</p>
              <p className="text-2xl font-bold text-gray-950 mt-1">{overview.totalUsers}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-[11px] font-semibold uppercase text-gray-400">Welcome Sent</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1">{overview.welcomeEmailsSent}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-[11px] font-semibold uppercase text-gray-400">Emails Delivered</p>
              <p className="text-2xl font-bold text-[var(--primary-text)] mt-1">{overview.deliveredEmails}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-[11px] font-semibold uppercase text-gray-400">Failed / Retrying</p>
              <p className="text-2xl font-bold text-red-600 mt-1">{overview.failedOrRetryingEmails}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-[11px] font-semibold uppercase text-gray-400">Active Tickets</p>
              <p className="text-2xl font-bold text-amber-700 mt-1">{overview.activeTickets}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <p className="text-[11px] font-semibold uppercase text-gray-400">Resolved Tickets</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{overview.resolvedTickets}</p>
            </div>
          </div>
        )}

        {notice && (
          <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-800 font-medium">
            {notice}
          </div>
        )}
        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium">
            {error}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="bg-gray-200/70 p-1 rounded-xl inline-flex items-center gap-1 mb-6 overflow-x-auto max-w-full">
          {[
            { id: 'tickets', label: `Support Tickets (${tickets.length})` },
            { id: 'welcome', label: `Welcome Emails (${welcomeRows.length})` },
            { id: 'emails', label: `Email History & Retries (${emailLogs.length})` },
            { id: 'security', label: `Security Monitor (${securityEvents.length})` },
            { id: 'privacy', label: 'Consent & Privacy' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-all ${
                activeTab === tab.id ? 'bg-white text-gray-950 shadow-xs font-semibold' : 'text-gray-600 hover:text-gray-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 1. SUPPORT TICKETS TAB */}
        {activeTab === 'tickets' && (
          <div className="space-y-4">
            <div className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={ticketQuery}
                onChange={(e) => setTicketQuery(e.target.value)}
                placeholder="Search by user email or Ticket ID (e.g. LPZ-...)"
                className="flex-1 px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
              <select
                value={ticketStatusFilter}
                onChange={(e) => setTicketStatusFilter(e.target.value)}
                className="px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-sm"
              >
                <option value="ALL">All Statuses</option>
                {TICKET_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {tickets.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
                No support tickets match the current search.
              </div>
            ) : (
              tickets.map((t) => {
                const edit = ticketEdits[t.ticketId] || { status: t.status, internalNotes: t.internalNotes || '' };
                return (
                  <div key={t.ticketId} className="bg-white border border-gray-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="text-xs font-mono font-bold text-[var(--primary-text)]">{t.ticketId}</span>
                          <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${STATUS_BADGE[t.status] || STATUS_BADGE.Open}`}>
                            {t.status}
                          </span>
                          <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">{t.category}</span>
                        </div>
                        <h3 className="text-base font-bold text-gray-950">{t.subject}</h3>
                        <p className="text-xs text-gray-600 mt-0.5">
                          Requester: <strong>{t.name}</strong> ({t.email})
                        </p>
                      </div>
                      <div className="text-[11px] text-gray-500 sm:text-right space-y-0.5 shrink-0">
                        <div>Created: {fmtDate(t.createdAt)}</div>
                        <div>Updated: {fmtDate(t.updatedAt)}</div>
                        <div>Resolved: {fmtDate(t.resolvedAt)}</div>
                      </div>
                    </div>

                    <p className="text-sm text-gray-700 bg-gray-50 border border-gray-100 rounded-xl p-3.5 whitespace-pre-line">
                      {t.description}
                    </p>

                    {t.hasAttachment && (
                      <div>
                        <button
                          type="button"
                          onClick={() => handleDownloadAttachment(t)}
                          className="text-xs font-semibold text-[var(--primary-text)] hover:underline"
                        >
                          📎 Download Attachment ({t.attachmentName || 'file'})
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-gray-100 items-end">
                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                          Ticket Status
                        </label>
                        <select
                          value={edit.status}
                          onChange={(e) =>
                            setTicketEdits((prev) => ({
                              ...prev,
                              [t.ticketId]: { ...edit, status: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs sm:text-sm"
                        >
                          {TICKET_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>

                      <div className="md:col-span-7">
                        <label className="block text-[11px] font-semibold uppercase text-gray-500 mb-1">
                          Internal Support Notes (Admin Only)
                        </label>
                        <input
                          type="text"
                          value={edit.internalNotes}
                          onChange={(e) =>
                            setTicketEdits((prev) => ({
                              ...prev,
                              [t.ticketId]: { ...edit, internalNotes: e.target.value },
                            }))
                          }
                          placeholder="Add internal investigation notes..."
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs sm:text-sm"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <button
                          type="button"
                          disabled={savingTicketId === t.ticketId}
                          onClick={() => handleSaveTicket(t.ticketId)}
                          className="w-full theme-btn-primary text-white font-semibold py-2 px-4 rounded-lg text-xs sm:text-sm disabled:opacity-50"
                        >
                          {savingTicketId === t.ticketId ? 'Saving...' : 'Update'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* 2. WELCOME EMAIL STATUS TAB */}
        {activeTab === 'welcome' && (
          <div className="space-y-4">
            <div className="bg-white border border-gray-200 rounded-xl p-4">
              <input
                type="text"
                value={welcomeQuery}
                onChange={(e) => setWelcomeQuery(e.target.value)}
                placeholder="Search users by name or email..."
                className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-4">User ID</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Welcome Sent</th>
                    <th className="py-3 px-4">Delivery Status</th>
                    <th className="py-3 px-4">Sent At</th>
                    <th className="py-3 px-4">Retries</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {welcomeRows.map((row) => (
                    <tr key={row.userId} className="hover:bg-gray-50/70">
                      <td className="py-3 px-4 font-mono text-xs text-gray-600">#{row.userId}</td>
                      <td className="py-3 px-4 font-semibold text-gray-900">{row.name}</td>
                      <td className="py-3 px-4 text-gray-700">{row.email}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${row.welcomeEmailSent ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                          {row.welcomeEmailSent ? 'Yes' : 'No'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${EMAIL_STATUS_BADGE[row.latestStatus] || EMAIL_STATUS_BADGE.NOT_SENT}`}>
                          {row.latestStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-500">{fmtDate(row.welcomeEmailSentAt)}</td>
                      <td className="py-3 px-4 text-xs text-gray-600">{row.retryCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. EMAIL LOGS & RETRIES TAB */}
        {activeTab === 'emails' && (
          <div className="space-y-4">
            <div className="bg-white border border-gray-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={emailQuery}
                onChange={(e) => setEmailQuery(e.target.value)}
                placeholder="Search recipient email, subject, or ticket ID..."
                className="px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
              <select
                value={emailTypeFilter}
                onChange={(e) => setEmailTypeFilter(e.target.value)}
                className="px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-sm"
              >
                <option value="ALL">All Email Types</option>
                <option value="WELCOME">WELCOME</option>
                <option value="SUPPORT_CONFIRMATION">SUPPORT_CONFIRMATION</option>
                <option value="SUPPORT_NOTIFICATION">SUPPORT_NOTIFICATION</option>
              </select>
              <select
                value={emailStatusFilter}
                onChange={(e) => setEmailStatusFilter(e.target.value)}
                className="px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-sm"
              >
                <option value="ALL">All Delivery Statuses</option>
                <option value="FAILED_OR_RETRY">Failed / Retry Scheduled</option>
                <option value="SENT">SENT</option>
                <option value="SENT_STAGING">SENT_STAGING</option>
                <option value="QUEUED">QUEUED</option>
                <option value="RETRY_SCHEDULED">RETRY_SCHEDULED</option>
                <option value="FAILED">FAILED</option>
              </select>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Recipient</th>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Retries</th>
                    <th className="py-3 px-4">Sent At</th>
                    <th className="py-3 px-4">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {emailLogs.map((log) => (
                    <tr key={log.emailId} className="hover:bg-gray-50/70">
                      <td className="py-3 px-4 font-mono text-xs text-gray-600">#{log.emailId}</td>
                      <td className="py-3 px-4 font-semibold text-xs text-gray-800">{log.emailType}</td>
                      <td className="py-3 px-4 text-gray-700">{log.recipient}</td>
                      <td className="py-3 px-4 text-gray-900 max-w-[260px] truncate" title={log.subject}>
                        {log.subject}
                        {log.errorMessage && (
                          <div className="text-[11px] text-red-600 truncate">{log.errorMessage}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${EMAIL_STATUS_BADGE[log.deliveryStatus] || ''}`}>
                          {log.deliveryStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-600">{log.retryCount} / {log.maxRetries}</td>
                      <td className="py-3 px-4 text-xs text-gray-500">{fmtDate(log.sentAt || log.createdAt)}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleInspectEmail(log.emailId)}
                            className="text-xs font-medium text-[var(--primary-text)] hover:underline"
                          >
                            Preview
                          </button>
                          {(log.deliveryStatus === 'FAILED' || log.deliveryStatus === 'RETRY_SCHEDULED' || log.deliveryStatus === 'QUEUED') && (
                            <button
                              type="button"
                              disabled={retryingId === log.emailId}
                              onClick={() => handleRetryEmail(log.emailId)}
                              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold disabled:opacity-50"
                            >
                              {retryingId === log.emailId ? 'Retrying...' : 'Retry'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. SECURITY MONITOR TAB */}
        {activeTab === 'security' && (
          <div className="space-y-4">
            {securitySummary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <p className="text-[11px] font-semibold uppercase text-gray-400">Critical (24h)</p>
                  <p className="text-2xl font-bold text-red-600 mt-1">{securitySummary.criticalEvents24h ?? 0}</p>
                </div>
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <p className="text-[11px] font-semibold uppercase text-gray-400">Auth Failures (24h)</p>
                  <p className="text-2xl font-bold text-amber-700 mt-1">{securitySummary.authFailures24h ?? 0}</p>
                </div>
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <p className="text-[11px] font-semibold uppercase text-gray-400">OTP Blocks (24h)</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{securitySummary.otpAbuseBlocks24h ?? 0}</p>
                </div>
                <div className="bg-white border border-gray-200 rounded-xl p-4">
                  <p className="text-[11px] font-semibold uppercase text-gray-400">WAF / Rate Blocks (24h)</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{(securitySummary.wafBlocks24h ?? 0) + (securitySummary.rateLimitBlocks24h ?? 0)}</p>
                </div>
              </div>
            )}
            <div className="bg-white border border-gray-200 rounded-2xl overflow-x-auto shadow-xs">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Severity</th>
                    <th className="py-3 px-4">Event</th>
                    <th className="py-3 px-4">Client IP</th>
                    <th className="py-3 px-4">Target</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {securityEvents.map((ev, idx) => (
                    <tr key={ev.id || idx} className="hover:bg-gray-50/70">
                      <td className="py-3 px-4 text-xs text-gray-500 whitespace-nowrap">{fmtDate(ev.createdAt)}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                          ev.severity === 'CRITICAL' ? 'bg-red-50 text-red-700 border-red-200'
                            : ev.severity === 'WARN' ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-gray-100 text-gray-700 border-gray-200'
                        }`}>
                          {ev.severity}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-gray-800">{ev.eventType}</td>
                      <td className="py-3 px-4 font-mono text-xs text-gray-600">{ev.clientIp}</td>
                      <td className="py-3 px-4 text-xs text-gray-700">{ev.target}</td>
                      <td className="py-3 px-4 text-xs text-gray-600">{ev.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Email Preview Modal */}
        {previewEmail && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] font-bold uppercase text-[var(--primary-text)]">{previewEmail.emailType}</span>
                  <h3 className="text-base font-bold text-gray-950">{previewEmail.subject}</h3>
                  <p className="text-xs text-gray-500">To: {previewEmail.recipient} · Status: {previewEmail.deliveryStatus}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewEmail(null)}
                  className="text-gray-500 hover:text-gray-900 text-lg font-bold px-2"
                >
                  ✕
                </button>
              </div>
              <div className="p-6 overflow-y-auto space-y-5 bg-gray-50">
                <div>
                  <div className="text-xs font-bold uppercase text-gray-500 mb-2">Rendered HTML Email</div>
                  <iframe
                    title="Email Preview"
                    srcDoc={previewEmail.htmlBody || ''}
                    sandbox=""
                    className="w-full h-96 bg-white border border-gray-200 rounded-xl"
                  />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase text-gray-500 mb-2">Plain-Text Version</div>
                  <pre className="p-4 bg-white border border-gray-200 rounded-xl text-xs text-gray-800 whitespace-pre-wrap font-mono">
                    {previewEmail.textBody}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. CONSENT & PRIVACY MANAGEMENT TAB */}
        {activeTab === 'privacy' && (
          <AdminPrivacyTab />
        )}

      </div>
    </div>
  );
}
