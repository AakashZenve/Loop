import React, { useState } from 'react';
import LoopiazLogo from './LoopiazLogo';
import { api } from '../services/api';
import ConsentCheckbox from './ConsentCheckbox';
import PolicyModal from './PolicyModal';

export default function SignInModal({
  isOpen = false,
  onClose,
  onSuccess,
  targetAction = 'join',
  activePolicies = {},
}) {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaSetupInfo, setMfaSetupInfo] = useState(null);
  const [mfaCode, setMfaCode] = useState('');
  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetOtpCode, setResetOtpCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentError, setConsentError] = useState('');
  const [policyModalKey, setPolicyModalKey] = useState('');

  if (!isOpen) return null;

  const handleVerifyMfa = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = mfaSetupInfo
        ? await api.enableMfa(mfaCode.trim())
        : await api.verifyMfa({ mfaChallengeToken, code: mfaCode.trim() });
      if (res.success && res.user) {
        setMfaChallengeToken('');
        setMfaSetupInfo(null);
        setMfaCode('');
        if (onSuccess) onSuccess(res.user, targetAction);
        if (onClose) onClose();
      } else {
        setErrorMsg(res.error || 'Invalid authenticator code.');
      }
    } catch (err) {
      if (err.message) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('MFA verification failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setResetNotice('');
    if (!resetEmail.trim()) {
      setErrorMsg('Please enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.sendPasswordResetOtp({ email: resetEmail.trim() });
      if (res.success) {
        setResetOtpSent(true);
        setResetNotice(res.message || 'Verification OTP sent.');
      } else {
        setErrorMsg(res.error || 'Could not send password reset OTP.');
      }
    } catch {
      setErrorMsg('Unable to send password reset OTP right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await api.confirmPasswordResetByOtp({
        email: resetEmail.trim(),
        otp: resetOtpCode.trim(),
        newPassword: resetNewPassword,
      });
      if (res.success) {
        setResetMode(false);
        setResetOtpSent(false);
        setResetOtpCode('');
        setResetNewPassword('');
        setEmail(resetEmail.trim());
        setResetNotice(res.message || 'Password reset successfully. Please sign in.');
      } else {
        setErrorMsg(res.error || 'Password reset failed.');
      }
    } catch {
      setErrorMsg('Unable to reset password right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setConsentError('');

    if (mode === 'signup' && !consentAccepted) {
      setConsentError('Please read and agree to the Privacy Policy and Terms & Conditions before creating your account.');
      return;
    }

    setLoading(true);

    try {
      let result;
      if (mode === 'signin') {
        result = await api.login({ email, password });
      } else {
        result = await api.register({
          name: name.trim() || email.split('@')[0],
          email: email.trim(),
          password,
          role: 'Filmmaker',
          department: 'Direction',
          consentAccepted: true,
          privacyPolicyVersion: activePolicies?.PRIVACY_POLICY?.version || '1.0.0',
          termsVersion: activePolicies?.TERMS_AND_CONDITIONS?.version || '1.0.0',
        });
      }

      if (result.mfaRequired && result.mfaChallengeToken) {
        setMfaChallengeToken(result.mfaChallengeToken);
        setMfaCode('');
        return;
      }
      if (result.mfaSetupRequired) {
        const setup = await api.setupMfa();
        setMfaSetupInfo({ secret: setup.secret, otpauthUri: setup.otpauthUri });
        setMfaCode('');
        return;
      }

      if (result.success && result.user) {
        if (onSuccess) onSuccess(result.user, targetAction);
        if (onClose) onClose();
      } else {
        setErrorMsg(result.error || 'Authentication failed. Please verify credentials.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error occurred while signing in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-gray-100 p-6 sm:p-8">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center text-sm transition-colors"
          aria-label="Close"
        >
          ✕
        </button>

        {/* Logo & Header */}
        <div className="mb-6">
          <LoopiazLogo className="h-7 mb-3" />
          <h2 className="text-xl sm:text-2xl font-bold text-gray-950">
            {mode === 'signin' ? 'Sign in to Loopiaz' : 'Create an account'}
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Access film industry workspaces, casting notices and crew portfolios.
          </p>
        </div>

        {resetNotice && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {resetNotice}
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        {resetMode ? (
          <form onSubmit={resetOtpSent ? handleConfirmReset : handleSendResetOtp} className="space-y-4">
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
              <p className="font-bold">Reset Password via OTP</p>
              <p className="mt-0.5">Enter your registered email ID to receive an OTP.</p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Registered email address
              </label>
              <input
                type="email"
                required
                disabled={resetOtpSent}
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="you@cinema.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm disabled:bg-gray-100"
              />
            </div>
            {resetOtpSent && (
              <>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={8}
                  value={resetOtpCode}
                  onChange={(e) => setResetOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-mono tracking-widest"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                />
              </>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setResetMode(false); setResetOtpSent(false); setResetNotice(''); setErrorMsg(''); }}
                className="px-4 py-2.5 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2.5 px-4 rounded-xl theme-btn-primary text-white font-semibold text-sm disabled:opacity-50"
              >
                {loading ? 'Processing...' : resetOtpSent ? 'Update Password' : 'Send Reset OTP'}
              </button>
            </div>
          </form>
        ) : (mfaChallengeToken || mfaSetupInfo) ? (
          <form onSubmit={handleVerifyMfa} className="space-y-4">
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-1">
              <p className="font-bold">{mfaSetupInfo ? 'Set up Administrator MFA (TOTP)' : 'Two-Factor Authentication Required'}</p>
              {mfaSetupInfo ? (
                <>
                  <p>Add this key to your authenticator app:</p>
                  <p className="font-mono font-bold break-all bg-white px-2 py-1 rounded border border-blue-200">{mfaSetupInfo.secret}</p>
                </>
              ) : (
                <p>Enter the 6-digit code from your authenticator app.</p>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              required
              maxLength={6}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="6-digit MFA code"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm font-mono tracking-widest"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setMfaChallengeToken(''); setMfaSetupInfo(null); setMfaCode(''); setErrorMsg(''); }}
                className="px-4 py-2.5 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2.5 px-4 rounded-xl theme-btn-primary text-white font-semibold text-sm disabled:opacity-50"
              >
                {loading ? 'Verifying...' : mfaSetupInfo ? 'Verify & Enable MFA' : 'Verify & Sign In'}
              </button>
            </div>
          </form>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Full name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Christopher Nolan"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              Email address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@cinema.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-gray-700">
                Password
              </label>
              {mode === 'signin' && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setResetNotice('');
                    setResetOtpSent(false);
                    if (email.trim()) setResetEmail(email.trim());
                    setResetMode(true);
                  }}
                  className="text-xs text-[var(--primary-text)] font-medium hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
          </div>

          {mode === 'signup' && (
            <ConsentCheckbox
              id="modal-signup-consent"
              checked={consentAccepted}
              error={consentError}
              onChange={(val) => {
                setConsentAccepted(val);
                if (val) setConsentError('');
              }}
              onOpenPolicy={(key) => setPolicyModalKey(key)}
            />
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl theme-btn-primary text-white font-semibold text-sm transition-all shadow-sm disabled:opacity-50"
          >
            {loading ? 'Authenticating...' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>
        )}

        <div className="mt-5 text-center text-xs text-gray-500">
          {mode === 'signin' ? (
            <p>
              Don't have an account?{' '}
              <button
                type="button"
                onClick={() => setMode('signup')}
                className="text-[var(--primary-text)] font-semibold hover:underline"
              >
                Sign up free
              </button>
            </p>
          ) : (
            <p>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => setMode('signin')}
                className="text-[var(--primary-text)] font-semibold hover:underline"
              >
                Sign in
              </button>
            </p>
          )}
        </div>
      </div>

      <PolicyModal
        isOpen={Boolean(policyModalKey)}
        docKey={policyModalKey || 'PRIVACY_POLICY'}
        activePolicies={activePolicies}
        onClose={() => setPolicyModalKey('')}
      />
    </div>
  );
}
