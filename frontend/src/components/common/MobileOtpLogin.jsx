import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authApi } from '../../services/api';
import { Button } from './Button';
import { Input } from './Input';

export const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)' },
  { code: '+1', label: 'US / Canada (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+61', label: 'Australia (+61)' },
  { code: '+65', label: 'Singapore (+65)' },
  { code: '+971', label: 'UAE (+971)' },
  { code: '+49', label: 'Germany (+49)' },
];

export const MobileOtpLogin = ({ onAuthenticated }) => {
  const { authConfig, loginWithMobile } = useAuth();
  const { showToast } = useToast();

  const [expanded, setExpanded] = useState(false);
  const [step, setStep] = useState('phone'); // phone | otp
  const [countryCode, setCountryCode] = useState('+91');
  const [number, setNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const smsEnabled = Boolean(authConfig?.sms_enabled);

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const sendCode = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setInfo('');

    const cleaned = number.replace(/[\s\-().]+/g, '');
    if (!cleaned || !/^[0-9]{6,14}$/.test(cleaned)) {
      setError('Enter a valid mobile number using digits only.');
      return;
    }

    try {
      setLoading(true);
      const res = await authApi.mobileLoginSend(countryCode, cleaned);
      setStep('otp');
      setOtp('');
      setResendSeconds(res?.resend_after_seconds || authConfig?.otp_resend_cooldown_seconds || 60);
      setInfo(res?.message || 'If this mobile number is linked to an account, we sent a 6-digit verification code.');
    } catch (err) {
      setError(err.message || 'Could not send verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (e) => {
    e.preventDefault();
    setError('');

    if (!/^[0-9]{6}$/.test(otp)) {
      setError('Enter the 6-digit verification code.');
      return;
    }

    try {
      setLoading(true);
      const cleaned = number.replace(/[\s\-().]+/g, '');
      const profile = await loginWithMobile(countryCode, cleaned, otp);
      showToast('Signed in with mobile.', 'success');
      if (onAuthenticated) onAuthenticated(profile);
    } catch (err) {
      setError(err.message || 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  };

  const editNumber = () => {
    setStep('phone');
    setOtp('');
    setError('');
    setInfo('');
  };

  if (!expanded) {
    return (
      <div className="mobile-otp-trigger">
        <button
          type="button"
          className="mobile-auth-btn w-full"
          disabled={!smsEnabled}
          aria-expanded={expanded}
          onClick={() => setExpanded(true)}
        >
          <span>Continue with mobile</span>
        </button>
        {!smsEnabled && (
          <p className="auth-status-note" role="status">
            Mobile sign-in is unavailable. You can still use email.
          </p>
        )}
      </div>
    );
  }

  return (
    <section className="mobile-otp-panel" aria-label="Continue with mobile">
      <div className="mobile-otp-header">
        <h3 className="mobile-otp-title">Continue with mobile</h3>
        <button
          type="button"
          className="text-link-button"
          disabled={loading}
          onClick={() => {
            setExpanded(false);
            editNumber();
          }}
        >
          Close
        </button>
      </div>

      {error && (
        <div className="auth-alert error-alert" role="alert">
          <span>{error}</span>
        </div>
      )}
      {info && (
        <p className="auth-status-note" role="status" aria-live="polite">
          {info}
        </p>
      )}

      {step === 'phone' ? (
        <form onSubmit={sendCode} className="mobile-otp-form" noValidate>
          <div className="mobile-number-grid">
            <div className="mobile-cc-field">
              <label htmlFor="mobile-login-cc" className="field-label">Code</label>
              <select
                id="mobile-login-cc"
                className="mobile-select"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                disabled={loading}
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <Input
              id="mobile-login-number"
              label="Mobile number"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="9876543210"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              disabled={loading}
              required
            />
          </div>
          <Button type="submit" variant="outline" size="md" className="w-full" loading={loading}>
            Send 6-digit code
          </Button>
          <p className="auth-status-note">
            Works for verified mobile numbers already linked to a Sangram account.
          </p>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="mobile-otp-form" noValidate>
          <div className="mobile-edit-row">
            <span className="mobile-target-hint">Number ending in {number.replace(/\D/g, '').slice(-4)}</span>
            <button type="button" className="text-link-button" onClick={editNumber} disabled={loading}>
              Edit number
            </button>
          </div>
          <Input
            id="mobile-login-otp"
            autoFocus
            label="6-digit verification code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="000000"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
            disabled={loading}
            required
          />
          <Button type="submit" variant="primary" size="md" className="w-full" loading={loading} disabled={otp.length !== 6}>
            Verify & Sign in
          </Button>
          <div className="mobile-resend-row">
            {resendSeconds > 0 ? (
              <span className="auth-status-note" role="status">
                Resend code in {resendSeconds}s
              </span>
            ) : (
              <button type="button" className="text-link-button" onClick={() => sendCode()} disabled={loading}>
                Resend code
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
};
