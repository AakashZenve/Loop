import React, { useState } from 'react';
import { api } from '../services/api';
import ConsentCheckbox from './ConsentCheckbox';

export default function ConsentUpdateModal({
  isOpen,
  currentUser,
  activePolicies = {},
  onOpenPolicy,
  onConsentAccepted,
  onAccountClosed,
  onOpenPrivacyDashboard,
  onDismissRestricted,
}) {
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [declinedView, setDeclinedView] = useState(false);
  const [closeReason, setCloseReason] = useState('');
  const [notice, setNotice] = useState('');

  if (!isOpen || !currentUser?.consentRequired) return null;

  const privacyVer =
    currentUser.currentPrivacyPolicyVersion ||
    activePolicies?.PRIVACY_POLICY?.version ||
    '1.0.0';
  const termsVer =
    currentUser.currentTermsVersion ||
    activePolicies?.TERMS_AND_CONDITIONS?.version ||
    '1.0.0';
  const summary =
    currentUser.policyUpdateSummary ||
    activePolicies?.PRIVACY_POLICY?.summaryOfChanges ||
    'Please review and accept our updated Privacy Policy and Terms & Conditions to continue using all Loopiaz features.';

  const handleAccept = async (e) => {
    e.preventDefault();
    setError('');
    if (!checked) {
      setError('Please manually check the box above to confirm your consent before continuing.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.acceptPrivacyConsent({
        consentAccepted: true,
        privacyPolicyVersion: privacyVer,
        termsVersion: termsVer,
        source: 'WEB_POLICY_UPDATE_MODAL',
      });
      if (res?.success && res?.user) {
        setChecked(false);
        onConsentAccepted && onConsentAccepted(res.user);
      } else {
        setError(res?.error || 'Could not record consent.');
      }
    } catch (err) {
      setError(err.message || 'Failed to record consent.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDecline = async () => {
    setError('');
    setSubmitting(true);
    try {
      const res = await api.declinePrivacyConsent({ source: 'WEB_POLICY_UPDATE_MODAL' });
      setDeclinedView(true);
      if (res?.user && onConsentAccepted) {
        onConsentAccepted(res.user);
      }
    } catch (err) {
      setError(err.message || 'Unable to record your choice.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExport = async () => {
    setError('');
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
      setNotice('Personal data export downloaded.');
    } catch (err) {
      setError(err.message || 'Unable to export data.');
    }
  };

  const handleCloseAccount = async () => {
    setError('');
    setSubmitting(true);
    try {
      await api.closeMyAccount(closeReason || 'Declined updated Privacy Policy / Terms');
      onAccountClosed && onAccountClosed();
    } catch (err) {
      setError(err.message || 'Unable to close account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Privacy Policy and Terms Consent Required"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl border border-gray-200">
        <div className="px-6 py-5 border-b border-gray-100 bg-gray-50">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
              Consent Required
            </span>
            <span className="text-[11px] text-gray-500">
              Privacy v{privacyVer} • Terms v{termsVer}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-gray-950">
            Review &amp; Accept Updated Policies
          </h2>
          <p className="text-xs text-gray-600 mt-1">
            To continue using Loopiaz workspace, casting, and portfolio features, please review our Privacy Policy and Terms &amp; Conditions.
          </p>
        </div>

        <div className="p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950 leading-relaxed">
            <p className="font-semibold mb-1">Summary of Policy Details &amp; Changes:</p>
            <p>{summary}</p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
              {notice}
            </div>
          )}

          {!declinedView ? (
            <form onSubmit={handleAccept} className="space-y-4">
              <ConsentCheckbox
                id="modal-policy-update-consent"
                checked={checked}
                onChange={(val) => {
                  setChecked(val);
                  if (val) setError('');
                }}
                onOpenPolicy={onOpenPolicy}
              />

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleDecline}
                  disabled={submitting}
                  className="px-3.5 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 text-center"
                >
                  Decline
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-[var(--primary-color)] hover:bg-[var(--primary-hover)] text-white text-xs font-semibold shadow-sm disabled:opacity-50 text-center"
                >
                  {submitting ? 'Saving...' : 'Agree & Continue'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <p className="font-semibold">Access to platform features is restricted</p>
                <p>
                  Because you declined the policy, you can still view our privacy policies, manage privacy requests, export your data, or close your account.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleExport}
                  className="px-3.5 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-800 hover:bg-gray-50"
                >
                  Export My Data (JSON)
                </button>
                {onOpenPrivacyDashboard && (
                  <button
                    type="button"
                    onClick={onOpenPrivacyDashboard}
                    className="px-3.5 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-800 hover:bg-gray-50"
                  >
                    Open Privacy Settings
                  </button>
                )}
                {onDismissRestricted && (
                  <button
                    type="button"
                    onClick={onDismissRestricted}
                    className="px-3.5 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Continue in Restricted Mode
                  </button>
                )}
              </div>

              <div className="pt-3 border-t border-gray-200 space-y-2">
                <label className="block text-xs font-semibold text-gray-800">
                  Close Account (Optional reason)
                </label>
                <input
                  type="text"
                  value={closeReason}
                  onChange={(e) => setCloseReason(e.target.value)}
                  placeholder="Reason for closing account (optional)"
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs"
                />
                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setDeclinedView(false)}
                    className="text-xs font-semibold text-[var(--primary-text)] hover:underline text-center sm:text-left"
                  >
                    ← Back to Accept Policy
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseAccount}
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 text-center"
                  >
                    {submitting ? 'Closing...' : 'Close My Account'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
