import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

const REQUEST_OPTIONS = [
  { value: 'DATA_ACCESS', label: 'Personal Data Access Request' },
  { value: 'DATA_CORRECTION', label: 'Personal Information Correction Request' },
  { value: 'DATA_EXPORT', label: 'Data Export Request' },
  { value: 'ACCOUNT_DELETION', label: 'Account Deletion Request' },
];

function fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function UserPrivacyDashboard({
  currentUser,
  onOpenPolicy,
  onOpenSupport,
  onUserUpdated,
  onAccountClosed,
}) {
  const [privacyData, setPrivacyData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [requestType, setRequestType] = useState('DATA_ACCESS');
  const [requestDetails, setRequestDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadPrivacy = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.getMyPrivacyStatus();
      setPrivacyData(res);
    } catch (err) {
      setError(err.message || 'Unable to load privacy & consent details.');
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    loadPrivacy();
  }, [loadPrivacy]);

  if (!currentUser) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-12 rounded-2xl bg-white border border-gray-200 shadow-xs text-center">
        <h2 className="text-xl font-bold text-gray-950">Sign in required</h2>
        <p className="text-sm text-gray-600 mt-1.5">
          Please sign in to manage your privacy settings and consent history.
        </p>
      </div>
    );
  }

  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await api.submitPrivacyRequest({
        requestType,
        details: requestDetails.trim(),
      });
      if (res?.success) {
        setNotice(`Privacy request ${res.request?.requestId || ''} submitted.`);
        setRequestDetails('');
        await loadPrivacy();
      } else {
        setError(res?.error || 'Could not submit privacy request.');
      }
    } catch (err) {
      setError(err.message || 'Failed to submit privacy request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportData = async () => {
    setError('');
    setNotice('');
    setExporting(true);
    try {
      const res = await api.exportMyPrivacyData();
      const blob = new Blob([JSON.stringify(res.export, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `loopiaz-personal-data-${currentUser.id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice('Personal data export downloaded as JSON.');
    } catch (err) {
      setError(err.message || 'Failed to export personal data.');
    } finally {
      setExporting(false);
    }
  };

  const handleAcceptLatest = async () => {
    setError('');
    setNotice('');
    try {
      const res = await api.acceptPrivacyConsent({
        consentAccepted: true,
        privacyPolicyVersion: privacyData?.currentPrivacyPolicyVersion,
        termsVersion: privacyData?.currentTermsVersion,
        source: 'USER_PRIVACY_DASHBOARD',
      });
      if (res?.success && res?.user) {
        onUserUpdated && onUserUpdated(res.user);
        setNotice('Updated policy consent recorded.');
        await loadPrivacy();
      }
    } catch (err) {
      setError(err.message || 'Unable to record consent.');
    }
  };

  const handleCloseAccount = async () => {
    if (!window.confirm('Are you sure you want to close your account and sign out all active sessions?')) {
      return;
    }
    setError('');
    try {
      await api.closeMyAccount('Closed from User Privacy Dashboard');
      onAccountClosed && onAccountClosed();
    } catch (err) {
      setError(err.message || 'Unable to close account.');
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 leading-relaxed">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-700 leading-relaxed">
          {notice}
        </div>
      )}

      {/* Consent Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col justify-between h-full">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              Consent Status
            </p>
            <p className="text-lg font-bold text-gray-950 mt-1.5 break-words">
              {loading ? '...' : privacyData?.consentStatus || 'PENDING_CONSENT'}
            </p>
          </div>
          {privacyData?.consentRequired && (
            <button
              type="button"
              onClick={handleAcceptLatest}
              className="mt-2.5 text-left text-xs font-semibold text-[var(--primary-text)] hover:underline"
            >
              Review &amp; Accept Latest →
            </button>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col justify-between h-full">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              Privacy Policy Version
            </p>
            <p className="text-lg font-bold text-gray-950 mt-1.5 break-words">
              v{privacyData?.acceptedPrivacyPolicyVersion || 'Not accepted'}
            </p>
          </div>
          <p className="text-[11px] text-gray-500 mt-1.5">
            Current: v{privacyData?.currentPrivacyPolicyVersion || '1.0.0'}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col justify-between h-full">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              Terms &amp; Conditions Version
            </p>
            <p className="text-lg font-bold text-gray-950 mt-1.5 break-words">
              v{privacyData?.acceptedTermsVersion || 'Not accepted'}
            </p>
          </div>
          <p className="text-[11px] text-gray-500 mt-1.5">
            Current: v{privacyData?.currentTermsVersion || '1.0.0'}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col justify-between h-full">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              Accepted Consent Date
            </p>
            <p className="text-sm font-bold text-gray-950 mt-1.5 leading-snug break-words">
              {fmtDate(privacyData?.consentTimestamp)}
            </p>
          </div>
        </div>
      </div>

      {/* Quick Actions & Policies */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="p-6 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col h-full space-y-4">
          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-gray-950">Submit a Privacy Request</h3>
            <p className="text-xs text-gray-600 leading-relaxed">
              Submit a request for personal data access, information correction, data export, or account deletion.
            </p>
          </div>

          <form onSubmit={handleSubmitRequest} className="flex-1 flex flex-col space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Request Type
              </label>
              <select
                value={requestType}
                onChange={(e) => setRequestType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30 focus:border-[var(--primary-color)]"
              >
                {REQUEST_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Details / Notes
              </label>
              <textarea
                rows={3}
                value={requestDetails}
                onChange={(e) => setRequestDetails(e.target.value)}
                placeholder="Describe what data you want to access, correct, export, or delete..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm resize-y focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/30 focus:border-[var(--primary-color)]"
              />
            </div>

            <div className="mt-auto pt-2 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl theme-btn-primary text-white text-xs font-semibold disabled:opacity-50 text-center"
              >
                {submitting ? 'Submitting...' : 'Submit Request'}
              </button>
              <button
                type="button"
                onClick={handleExportData}
                disabled={exporting}
                className="px-4 py-2.5 rounded-xl border border-gray-300 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50 text-center"
              >
                {exporting ? 'Preparing...' : 'Download Data Export (JSON)'}
              </button>
            </div>
          </form>
        </div>

        <div className="p-6 rounded-2xl bg-white border border-gray-200 shadow-xs flex flex-col h-full space-y-4">
          <h3 className="text-base font-bold text-gray-950">Policies, Contact &amp; Account Closure</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onOpenPolicy && onOpenPolicy('privacy-policy')}
              className="px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 hover:bg-gray-50 text-left transition-colors"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy && onOpenPolicy('data-security-policy')}
              className="px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 hover:bg-gray-50 text-left transition-colors"
            >
              Data Security &amp; Protection Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy && onOpenPolicy('user-rights-policy')}
              className="px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 hover:bg-gray-50 text-left transition-colors"
            >
              User Rights &amp; Consent Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenPolicy && onOpenPolicy('terms-and-conditions')}
              className="px-3.5 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-800 hover:bg-gray-50 text-left transition-colors"
            >
              Terms &amp; Conditions
            </button>
          </div>

          <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-700 space-y-1.5">
            <p className="font-semibold text-gray-900">Privacy Support Contact</p>
            <p>
              Email:{' '}
              <a href="mailto:supportloopiaz@zenvevet.com" className="text-[var(--primary-text)] underline break-all">
                supportloopiaz@zenvevet.com
              </a>
            </p>
            {onOpenSupport && (
              <button
                type="button"
                onClick={() => onOpenSupport('Privacy & Data Request')}
                className="inline-flex items-center text-[var(--primary-text)] font-semibold hover:underline"
              >
                Open Support Ticket →
              </button>
            )}
          </div>

          <div className="mt-auto pt-4 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-gray-900">Close Account</p>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                Immediately close your account and revoke all active sessions.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCloseAccount}
              className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold shrink-0 self-start sm:self-center"
            >
              Close Account
            </button>
          </div>
        </div>
      </div>

      {/* Consent History */}
      <div className="p-6 rounded-2xl bg-white border border-gray-200 shadow-xs">
        <h3 className="text-base font-bold text-gray-950 mb-4">Consent History</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500">
                <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">Consent ID</th>
                <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">Status</th>
                <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">Privacy Ver.</th>
                <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">Terms Ver.</th>
                <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">Source</th>
                <th className="py-2.5 font-semibold whitespace-nowrap">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(privacyData?.consentHistory || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-gray-500 text-center">
                    No consent records found yet.
                  </td>
                </tr>
              ) : (
                (privacyData?.consentHistory || []).map((c) => (
                  <tr key={c.consentId} className="align-middle">
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-gray-700 whitespace-nowrap">{c.consentId}</td>
                    <td className="py-2.5 pr-4 font-semibold whitespace-nowrap">{c.consentStatus}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">v{c.privacyPolicyVersion}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">v{c.termsVersion}</td>
                    <td className="py-2.5 pr-4 text-gray-600 whitespace-nowrap">{c.consentSource}</td>
                    <td className="py-2.5 text-gray-600 whitespace-nowrap">{fmtDate(c.consentTimestamp)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Privacy Requests History */}
      <div className="p-6 rounded-2xl bg-white border border-gray-200 shadow-xs">
        <h3 className="text-base font-bold text-gray-950 mb-4">Your Privacy Requests</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500">
                <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">Request ID</th>
                <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">Type</th>
                <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">Status</th>
                <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">Details</th>
                <th className="py-2.5 font-semibold whitespace-nowrap">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(privacyData?.privacyRequests || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-gray-500 text-center">
                    No privacy requests submitted yet.
                  </td>
                </tr>
              ) : (
                (privacyData?.privacyRequests || []).map((r) => (
                  <tr key={r.requestId} className="align-middle">
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-gray-700 whitespace-nowrap">{r.requestId}</td>
                    <td className="py-2.5 pr-4 font-semibold whitespace-nowrap">{r.requestType}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">{r.status}</td>
                    <td className="py-2.5 pr-4 text-gray-600 max-w-xs truncate">{r.details || '—'}</td>
                    <td className="py-2.5 text-gray-600 whitespace-nowrap">{fmtDate(r.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
