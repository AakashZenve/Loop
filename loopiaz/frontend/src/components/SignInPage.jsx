import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import ConsentCheckbox from './ConsentCheckbox';
import PolicyModal from './PolicyModal';

// Safe allowlist of permitted redirect actions to prevent open redirect vulnerabilities
const ALLOWED_ACTIONS = {
  post_job: {
    badge: 'PRODUCTION ACCESS REQUIRED',
    title: 'Sign in to post a job',
    sub: 'Sign in to verify your production account and publish casting notices or crew calls.',
    targetTab: 'casting',
  },
  create_page: {
    badge: 'CREATOR STUDIO ACCESS',
    title: 'Sign in to create your page',
    sub: 'Sign in to publish your work, showreel, and craft portfolio across 24 film departments.',
    targetTab: 'discover',
  },
  join: {
    badge: 'LOOPIAZ ACCESS',
    title: 'Sign in to Loopiaz',
    sub: 'Join verified filmmakers, crew, and production houses across cinema.',
    targetTab: 'discover',
  },
  production_workspace: {
    badge: 'WORKSPACE ACCESS',
    title: 'Sign in to Production workspace',
    sub: 'Access production shortlists, call sheets, applicant tracking, and team reviews.',
    targetTab: 'casting',
  },
  add_film: {
    badge: 'CINEMA ARCHIVE ACCESS',
    title: 'Sign in to add a film',
    sub: 'Sign in to credit cast & crew and submit a motion picture to the Loopiaz directory.',
    targetTab: 'films',
  },
};

export default function SignInPage({
  targetAction = 'join',
  activePolicies = {},
  onCancel,
  onLoginSuccess,
  onOpenSupport,
}) {
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [authMethod, setAuthMethod] = useState('email'); // 'email' | 'mobile'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Direction');
  const [role, setRole] = useState('Director');
  const [showPassword, setShowPassword] = useState(false);

  // Mobile OTP (Twilio) state
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [maskedPhone, setMaskedPhone] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // OTP password reset state (supports Registered Email ID & Mobile Number via Twilio)
  const [resetMode, setResetMode] = useState(false);
  const [resetTargetType, setResetTargetType] = useState('email'); // 'email' | 'phone'
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetOtpTargetMasked, setResetOtpTargetMasked] = useState('');
  const [resetOtpNotice, setResetOtpNotice] = useState('');
  const [resetOtpCode, setResetOtpCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetSuccessMsg, setResetSuccessMsg] = useState('');

  // Admin MFA challenge & enrollment state
  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaSetupInfo, setMfaSetupInfo] = useState(null); // { secret, otpauthUri }
  const [mfaCode, setMfaCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentError, setConsentError] = useState('');
  const [policyModalKey, setPolicyModalKey] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const resetOtpFlow = () => {
    setOtpSent(false);
    setOtpCode('');
    setMaskedPhone('');
    setResetMode(false);
    setResetOtpSent(false);
    setResetOtpTargetMasked('');
    setResetOtpNotice('');
    setResetOtpCode('');
    setResetNewPassword('');
    setResetSuccessMsg('');
    setErrorMsg('');
  };

  const handleSendResetOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setResetSuccessMsg('');
    setResetOtpNotice('');
    if (resetTargetType === 'email') {
      if (!resetEmail.trim()) {
        setErrorMsg('Please enter the registered email ID for your account.');
        return;
      }
    } else if (!phoneNumber.trim()) {
      setErrorMsg('Please enter the mobile number linked to your account.');
      return;
    }
    setLoading(true);
    try {
      const res = resetTargetType === 'email'
        ? await api.sendPasswordResetOtp({ email: resetEmail.trim() })
        : await api.sendPasswordResetOtp({ phone: phoneNumber.trim(), countryCode });
      if (res.success) {
        setResetOtpSent(true);
        const masked = res.targetMasked || res.phoneMasked || (resetTargetType === 'email' ? resetEmail.trim() : phoneNumber.trim());
        setResetOtpTargetMasked(masked);
        setMaskedPhone(masked);
        setResetOtpNotice(res.message || `Verification OTP sent to ${masked}.`);
        setResendCooldown(res.cooldownSeconds || 30);
      } else {
        setErrorMsg(res.error || 'Could not send password reset OTP.');
      }
    } catch {
      setErrorMsg('Unable to request password reset OTP right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmPasswordReset = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setResetSuccessMsg('');
    if (!resetOtpCode.trim() || !resetNewPassword) {
      setErrorMsg('Please enter the 6-digit OTP and your new password.');
      return;
    }
    setLoading(true);
    try {
      const res = resetTargetType === 'email'
        ? await api.confirmPasswordResetByOtp({
            email: resetEmail.trim(),
            otp: resetOtpCode.trim(),
            newPassword: resetNewPassword,
          })
        : await api.confirmPasswordResetByOtp({
            phone: phoneNumber.trim(),
            countryCode,
            otp: resetOtpCode.trim(),
            newPassword: resetNewPassword,
          });
      if (res.success) {
        setResetMode(false);
        setResetOtpSent(false);
        setResetOtpTargetMasked('');
        setResetOtpNotice('');
        setResetOtpCode('');
        setResetNewPassword('');
        setMode('signin');
        setAuthMethod('email');
        if (resetTargetType === 'email' && resetEmail.trim()) {
          setEmail(resetEmail.trim());
        }
        setResetSuccessMsg(res.message || 'Password reset successfully. Please sign in with your new password.');
      } else {
        setErrorMsg(res.error || 'Password reset failed.');
      }
    } catch {
      setErrorMsg('Unable to reset password right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Validate target action safely against allowlist
  const actionInfo = ALLOWED_ACTIONS[targetAction] || ALLOWED_ACTIONS.join;

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');

    if (mode === 'signup' && (!name.trim() || name.trim().length < 2)) {
      setErrorMsg('Please enter your full name before requesting an OTP.');
      return;
    }
    if (!phoneNumber.trim()) {
      setErrorMsg('Please enter your mobile number.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.sendPhoneOtp({
        phone: phoneNumber.trim(),
        countryCode,
        purpose: mode === 'signin' ? 'login' : 'register',
      });
      if (res.success) {
        setOtpSent(true);
        setMaskedPhone(res.phoneMasked || phoneNumber.trim());
        setResendCooldown(res.cooldownSeconds || 30);
      } else {
        setErrorMsg(res.error || 'Could not send OTP.');
      }
    } catch {
      setErrorMsg('Unable to request OTP right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfa = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!mfaCode.trim()) {
      setErrorMsg('Please enter the 6-digit authenticator code.');
      return;
    }
    setLoading(true);
    try {
      const res = mfaSetupInfo
        ? await api.enableMfa(mfaCode.trim())
        : await api.verifyMfa({ mfaChallengeToken, code: mfaCode.trim() });
      if (res.success && res.user) {
        setMfaChallengeToken('');
        setMfaSetupInfo(null);
        setMfaCode('');
        onLoginSuccess(res.user, targetAction);
      } else {
        setErrorMsg(res.error || 'Invalid authenticator code.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'MFA verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAuthResult = async (result) => {
    if (result.mfaRequired && result.mfaChallengeToken) {
      setMfaChallengeToken(result.mfaChallengeToken);
      setMfaCode('');
      return;
    }
    if (result.mfaSetupRequired) {
      try {
        const setup = await api.setupMfa();
        setMfaSetupInfo({ secret: setup.secret, otpauthUri: setup.otpauthUri });
        setMfaCode('');
      } catch (err) {
        setErrorMsg(err.message || 'Could not start administrator MFA setup.');
      }
      return;
    }
    if (result.success && result.user) {
      onLoginSuccess(result.user, targetAction);
    } else {
      setErrorMsg(result.error || 'Authentication failed. Please check your credentials.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setConsentError('');

    const privacyPolicyVersion = activePolicies?.PRIVACY_POLICY?.version || '1.0.0';
    const termsVersion = activePolicies?.TERMS_AND_CONDITIONS?.version || '1.0.0';

    if (authMethod === 'mobile') {
      if (!otpSent) {
        if (mode === 'signup' && !consentAccepted) {
          setConsentError('Please read and agree to the Privacy Policy and Terms & Conditions before creating your account.');
          return;
        }
        await handleSendOtp();
        return;
      }
      if (mode === 'signup' && !consentAccepted) {
        setConsentError('Please read and agree to the Privacy Policy and Terms & Conditions before creating your account.');
        return;
      }
      if (!otpCode.trim()) {
        setErrorMsg('Please enter the verification OTP sent to your mobile.');
        return;
      }
      setLoading(true);
      try {
        const result = mode === 'signin'
          ? await api.verifyPhoneLogin({
              phone: phoneNumber.trim(),
              countryCode,
              otp: otpCode.trim(),
            })
          : await api.registerWithPhone({
              phone: phoneNumber.trim(),
              countryCode,
              otp: otpCode.trim(),
              name: name.trim(),
              email: email.trim(),
              role,
              department,
              consentAccepted: true,
              privacyPolicyVersion,
              termsVersion,
            });
        await handleAuthResult(result);
      } catch {
        setErrorMsg('An unexpected error occurred during OTP verification.');
      } finally {
        setLoading(false);
      }
      return;
    }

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
          phone: phoneNumber.trim() ? `${countryCode}${phoneNumber.replace(/[^0-9]/g, '')}` : '',
          role,
          department,
          consentAccepted: true,
          privacyPolicyVersion,
          termsVersion,
        });
      }
      await handleAuthResult(result);
    } catch {
      setErrorMsg('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="relative w-full min-h-[calc(100vh-80px)] md:h-[calc(100vh-80px)] md:overflow-hidden flex items-center justify-center px-4 sm:px-8 lg:px-12 py-3"
      style={{
        backgroundImage: `url('/assets/login-bg.jpg'), url('./assets/login-bg.jpg')`,
        backgroundSize: 'cover',
        backgroundPosition: 'center center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      {/* Left side top: medium-sized brand headline over clear sky */}
      <div className="hidden lg:flex flex-col items-start absolute top-5 left-6 xl:top-6 xl:left-12 lg:max-w-[260px] xl:max-w-xs z-10 select-none pointer-events-none">
        <h2 className="text-2xl xl:text-[28px] font-extrabold tracking-tight leading-snug drop-shadow-[0_1px_1px_rgba(255,255,255,0.85)]">
          <span className="text-[#0f2361]">Dream.</span>{' '}
          <span className="text-[#f97316]">Create.</span>
          <br />
          <span className="bg-gradient-to-r from-[#7e22ce] via-[#a21caf] to-[#9333ea] bg-clip-text text-transparent">
            Collaborate.
          </span>
        </h2>
        <div className="mt-2 mb-2 h-[3px] w-36 rounded-full bg-gradient-to-r from-[#f97316] via-[#ec4899] to-[#7e22ce]" />
        <p className="text-sm xl:text-[15px] font-medium text-[#0f172a] leading-snug drop-shadow-[0_1px_1px_rgba(255,255,255,0.9)]">
          Join <span className="font-bold italic text-[#f97316]">Loopiaz</span> be part of a creative community.
        </p>
      </div>

      <div className="relative z-10 w-full max-w-[400px] max-h-[calc(100vh-96px)] overflow-y-auto bg-white/95 backdrop-blur-md rounded-2xl border border-white/80 shadow-2xl p-4 sm:p-5 transition-all">

        {/* Top row: return link + access badge */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500 hover:text-gray-900 transition-colors"
          >
            <span>←</span>
            <span>Back to {actionInfo.targetTab}</span>
          </button>
          <span className="inline-block text-[var(--primary-text)] font-bold text-[10px] tracking-wider uppercase bg-[var(--primary-soft)] px-2 py-0.5 rounded-full border border-[var(--primary-border)]">
            {actionInfo.badge}
          </span>
        </div>

        {/* Brand header */}
        <div className="mb-2.5 text-center">
          <h1 className="text-lg sm:text-xl font-bold text-gray-950 tracking-tight leading-tight">
            {mode === 'signin' ? actionInfo.title : 'Create your Loopiaz account'}
          </h1>
          <p className="text-gray-600 text-[11px] mt-0.5 leading-snug line-clamp-1">
            {actionInfo.sub}
          </p>
        </div>

        {/* Tab switch */}
        <div className="flex bg-gray-100/90 p-1 rounded-xl mb-2 border border-gray-200/60">
          <button
            type="button"
            onClick={() => { setMode('signin'); resetOtpFlow(); }}
            className={`flex-1 py-1 text-xs font-semibold rounded-lg transition-all ${
              mode === 'signin'
                ? 'bg-white text-gray-950 shadow-xs'
                : 'text-gray-600 hover:text-black'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); resetOtpFlow(); }}
            className={`flex-1 py-1 text-xs font-semibold rounded-lg transition-all ${
              mode === 'signup'
                ? 'bg-white text-gray-950 shadow-xs'
                : 'text-gray-600 hover:text-black'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Auth method switch: Email vs Mobile OTP (Twilio) */}
        <div className="flex bg-gray-100/70 p-0.5 rounded-xl mb-2.5 border border-gray-200/60">
          <button
            type="button"
            onClick={() => { setAuthMethod('mobile'); resetOtpFlow(); }}
            className={`flex-1 py-1 text-[11px] font-semibold rounded-lg transition-all ${
              authMethod === 'mobile'
                ? 'bg-[var(--primary-color)] text-white shadow-xs'
                : 'text-gray-600 hover:text-gray-950'
            }`}
          >
            Mobile Number (OTP)
          </button>
          <button
            type="button"
            onClick={() => { setAuthMethod('email'); resetOtpFlow(); }}
            className={`flex-1 py-1 text-[11px] font-semibold rounded-lg transition-all ${
              authMethod === 'email'
                ? 'bg-[var(--primary-color)] text-white shadow-xs'
                : 'text-gray-600 hover:text-gray-950'
            }`}
          >
            Email &amp; Password
          </button>
        </div>

        <div className="relative mb-2.5 flex items-center justify-center">
          <div className="border-t border-gray-200 w-full"></div>
          <span className="bg-white/95 px-2 text-[10px] uppercase tracking-wider text-gray-400 font-semibold absolute">
            {authMethod === 'mobile' ? 'continue with mobile otp' : 'continue with email'}
          </span>
        </div>

        {resetSuccessMsg && (
          <div className="mb-2 p-2 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
            <p>{resetSuccessMsg}</p>
          </div>
        )}

        {errorMsg && (
          <div className="mb-2 p-2 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 space-y-1">
            <p>{errorMsg}</p>
          </div>
        )}

        {resetMode ? (
          <form onSubmit={resetOtpSent ? handleConfirmPasswordReset : handleSendResetOtp} className="space-y-2.5">
            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
              <p className="font-bold">Reset Password via OTP</p>
              <p className="text-[11px] mt-0.5">
                {resetTargetType === 'email'
                  ? 'Enter your registered email ID to receive a password reset OTP.'
                  : 'Enter the mobile number linked to your Loopiaz account to receive a reset code.'}
              </p>
            </div>

            <div className="flex bg-gray-100 p-0.5 rounded-lg border border-gray-200/70">
              <button
                type="button"
                disabled={resetOtpSent}
                onClick={() => { setResetTargetType('email'); setErrorMsg(''); }}
                className={`flex-1 py-1 text-[11px] font-semibold rounded-md transition-all disabled:opacity-60 ${
                  resetTargetType === 'email' ? 'bg-white text-gray-950 shadow-xs' : 'text-gray-600'
                }`}
              >
                Registered Email ID
              </button>
              <button
                type="button"
                disabled={resetOtpSent}
                onClick={() => { setResetTargetType('phone'); setErrorMsg(''); }}
                className={`flex-1 py-1 text-[11px] font-semibold rounded-md transition-all disabled:opacity-60 ${
                  resetTargetType === 'phone' ? 'bg-white text-gray-950 shadow-xs' : 'text-gray-600'
                }`}
              >
                Mobile Number
              </button>
            </div>

            {resetTargetType === 'email' ? (
              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-0.5">
                  Registered Email Address *
                </label>
                <input
                  type="email"
                  required
                  disabled={resetOtpSent}
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-sm disabled:bg-gray-100"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-0.5">
                  Mobile Number *
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={countryCode}
                    disabled={resetOtpSent}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Country code"
                    className="w-24 px-2 py-1.5 rounded-xl border border-gray-300 text-xs font-semibold bg-white disabled:bg-gray-100"
                  >
                    <option value="+91">+91 IN</option>
                    <option value="+1">+1 US/CA</option>
                    <option value="+44">+44 UK</option>
                    <option value="+971">+971 AE</option>
                    <option value="+65">+65 SG</option>
                    <option value="+61">+61 AU</option>
                  </select>
                  <input
                    type="tel"
                    required
                    disabled={resetOtpSent}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="flex-1 px-3 py-1.5 rounded-xl border border-gray-300 text-sm disabled:bg-gray-100"
                  />
                </div>
              </div>
            )}

            {resetOtpSent && (
              <>
                {resetOtpNotice && (
                  <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                    {resetOtpNotice}
                  </p>
                )}
                <div className="flex items-center justify-between text-[11px] text-gray-600">
                  <span>Target: <strong>{resetOtpTargetMasked || maskedPhone}</strong></span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setResetOtpSent(false); setResetOtpCode(''); setResetOtpNotice(''); setErrorMsg(''); }}
                      className="text-gray-500 hover:underline"
                    >
                      Change
                    </button>
                    <button type="button" disabled={resendCooldown > 0 || loading} onClick={handleSendResetOtp} className="text-[var(--primary-text)] font-medium hover:underline disabled:opacity-50">
                      {resendCooldown > 0 ? `Resend (${resendCooldown}s)` : 'Resend OTP'}
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={8}
                  value={resetOtpCode}
                  onChange={(e) => setResetOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-sm font-mono tracking-widest"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars, letters + digit/symbol)"
                  className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-sm"
                />
              </>
            )}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => { setResetMode(false); setResetOtpSent(false); setResetOtpNotice(''); setErrorMsg(''); }}
                className="px-3 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 theme-btn-primary font-semibold py-2 rounded-xl text-sm disabled:opacity-50"
              >
                {loading ? 'Processing...' : resetOtpSent ? 'Update Password' : 'Send Reset OTP'}
              </button>
            </div>
          </form>
        ) : (mfaChallengeToken || mfaSetupInfo) ? (
          <form onSubmit={handleVerifyMfa} className="space-y-3">
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-1">
              <p className="font-bold">
                {mfaSetupInfo ? 'Set up Administrator MFA (TOTP)' : 'Two-Factor Authentication Required'}
              </p>
              {mfaSetupInfo ? (
                <>
                  <p>Add this key to Google Authenticator, 1Password, or Authy:</p>
                  <p className="font-mono font-bold break-all bg-white px-2 py-1 rounded border border-blue-200">
                    {mfaSetupInfo.secret}
                  </p>
                </>
              ) : (
                <p>Enter the 6-digit verification code from your authenticator app.</p>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="6-digit MFA code"
              className="w-full px-3 py-2 rounded-xl border border-gray-300 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { setMfaChallengeToken(''); setMfaSetupInfo(null); setMfaCode(''); setErrorMsg(''); }}
                className="px-3 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 theme-btn-primary font-semibold py-2 rounded-xl text-sm disabled:opacity-50"
              >
                {loading ? 'Verifying...' : mfaSetupInfo ? 'Verify & Enable MFA' : 'Verify & Sign In'}
              </button>
            </div>
          </form>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-2">
          {mode === 'signup' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-0.5">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-0.5">
                  Department
                </label>
                <select
                  value={department}
                  onChange={(e) => {
                    setDepartment(e.target.value);
                    setRole(e.target.value);
                  }}
                  className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                >
                  <option value="Direction">Direction</option>
                  <option value="Cinematography">Cinematography</option>
                  <option value="Production">Production</option>
                  <option value="Actor">Actor / Talent</option>
                  <option value="Sound">Sound</option>
                  <option value="Editing">Editing</option>
                  <option value="Screenwriting">Screenwriting</option>
                  <option value="Gaffer">Gaffer / Grip</option>
                  <option value="Art director">Art &amp; Production Design</option>
                </select>
              </div>
            </div>
          )}

          {authMethod === 'mobile' ? (
            <>
              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-0.5">
                  Mobile Number *
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={countryCode}
                    disabled={otpSent}
                    onChange={(e) => setCountryCode(e.target.value)}
                    aria-label="Country code"
                    className="w-24 px-2 py-1.5 rounded-xl border border-gray-300 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:bg-gray-100"
                  >
                    <option value="+91">+91 IN</option>
                    <option value="+1">+1 US/CA</option>
                    <option value="+44">+44 UK</option>
                    <option value="+971">+971 AE</option>
                    <option value="+65">+65 SG</option>
                    <option value="+61">+61 AU</option>
                  </select>
                  <input
                    type="tel"
                    required
                    disabled={otpSent}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="flex-1 px-3 py-1.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] disabled:bg-gray-100"
                  />
                </div>
              </div>

              {mode === 'signup' && !otpSent && (
                <div>
                  <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-0.5">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                  />
                </div>
              )}

              {otpSent && (
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between text-[11px] text-gray-600">
                    <span>
                      Code sent to <strong className="text-gray-900">{maskedPhone}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={resetOtpFlow}
                      className="text-[var(--primary-text)] font-medium hover:underline"
                    >
                      Change
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={8}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Enter 6-digit OTP"
                      className="flex-1 px-3 py-1.5 rounded-xl border border-gray-300 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                    />
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || loading}
                      onClick={handleSendOtp}
                      className="px-2.5 py-1.5 rounded-xl border border-gray-300 text-[11px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 shrink-0"
                    >
                      {resendCooldown > 0 ? `${resendCooldown}s` : 'Resend'}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'signup' && (
                <ConsentCheckbox
                  id="mobile-signup-consent"
                  checked={consentAccepted}
                  error={consentError}
                  onChange={(val) => {
                    setConsentAccepted(val);
                    if (val) setConsentError('');
                  }}
                  onOpenPolicy={(key) => setPolicyModalKey(key)}
                />
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full theme-btn-primary font-semibold py-2 rounded-xl text-sm transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  {loading
                    ? 'Processing...'
                    : !otpSent
                      ? 'Send OTP'
                      : mode === 'signin'
                        ? 'Verify OTP & Sign In'
                        : 'Verify OTP & Create Account'}
                </button>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-0.5">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                />
              </div>

              {mode === 'signup' && (
                <div>
                  <label className="block text-[10px] font-semibold text-gray-700 uppercase mb-0.5">
                    Mobile Number (Optional — for OTP sign-in)
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      aria-label="Country code"
                      className="w-24 px-2 py-1.5 rounded-xl border border-gray-300 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                    >
                      <option value="+91">+91 IN</option>
                      <option value="+1">+1 US/CA</option>
                      <option value="+44">+44 UK</option>
                      <option value="+971">+971 AE</option>
                      <option value="+65">+65 SG</option>
                      <option value="+61">+61 AU</option>
                    </select>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="flex-1 px-3 py-1.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]"
                    />
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-0.5">
                  <label className="block text-[10px] font-semibold text-gray-700 uppercase">
                    Password *
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setResetSuccessMsg('');
                        setResetOtpNotice('');
                        setResetOtpSent(false);
                        setResetTargetType('email');
                        if (email.trim()) setResetEmail(email.trim());
                        setResetMode(true);
                      }}
                      className="text-[11px] text-[var(--primary-text)] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 text-xs font-medium"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              {mode === 'signup' && (
                <ConsentCheckbox
                  id="email-signup-consent"
                  checked={consentAccepted}
                  error={consentError}
                  onChange={(val) => {
                    setConsentAccepted(val);
                    if (val) setConsentError('');
                  }}
                  onOpenPolicy={(key) => setPolicyModalKey(key)}
                />
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full theme-btn-primary font-semibold py-2 rounded-xl text-sm transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  {loading ? 'Verifying...' : mode === 'signin' ? 'Sign In & Continue' : 'Create Account & Continue'}
                </button>
              </div>
            </>
          )}
        </form>
        )}

        <div className="mt-2.5 pt-2 border-t border-gray-100 text-center space-y-0.5">
          <p className="text-[11px] text-gray-500">
            Need help?{' '}
            <button
              type="button"
              onClick={() => onOpenSupport && onOpenSupport('Login Problems')}
              className="text-[var(--primary-text)] font-semibold hover:underline"
            >
              Contact Support
            </button>
            {' · '}
            <a href="mailto:supportloopiaz@zenvevet.com" className="text-gray-400 hover:underline">
              supportloopiaz@zenvevet.com
            </a>
          </p>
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
