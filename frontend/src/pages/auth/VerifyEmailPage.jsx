import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../../components/common/Input';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Logo } from '../../components/common/Logo';
import { authApi } from '../../services/api';

export const VerifyEmailPage = () => {
  const { user, setUser } = useAuth();
  const { state } = useLocation();
  const [code, setCode] = useState('');
  const [resending, setResending] = useState(false);
  const valid = /^[0-9]{6}$/.test(code);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleVerify = async (e) => {
    e.preventDefault();
    if (!valid || loading || resending) return;
    setError('');
    setLoading(true);
    try {
      const result = await authApi.verifyEmail(code);
      if (!result.verified) {
        setError('Email not verified. Check your code and try again.');
        return;
      }
      setUser(current => current && { ...current, email_verified: true });
      showToast('Email verified successfully.', 'success');
      const safeFrom =
        typeof state?.from === 'string' && /^\/app(?:[/?#]|$)/.test(state.from) && !state.from.includes('\\')
          ? state.from
          : null;
      navigate(safeFrom || (state?.fromArena || user?.onboarding_completed ? '/app/arena' : '/onboarding'), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setError('');
    try {
      await authApi.resendVerification();
      setCode('');
      showToast('A new verification code was sent.', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="auth-box animate-scale-in">
      <div className="auth-box-header text-center">
        <div className="flex justify-center mb-3">
          <Logo size="md" showWordmark={true} href="/home" />
        </div>
        <h2 className="auth-title">Verify your email</h2>
        <p className="auth-sub">
          We sent a 6-digit confirmation code to your email. Enter it below to activate your account.
        </p>
      </div>

      <form onSubmit={handleVerify} className="verify-form">
        {error && <div className="auth-alert error-alert" role="alert">{error}</div>}
        <Input
          id="verification-code"
          label="6-digit verification code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ''))}
          disabled={loading || resending}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full mt-4"
          loading={loading}
          disabled={!valid || resending}
        >
          Confirm & Continue
        </Button>
      </form>

      <div className="resend-row text-center mt-4">
        <span>Didn't receive the email? </span>
        <button type="button" disabled={loading || resending} onClick={handleResend} className="text-link-button">
          {resending ? 'Sending…' : 'Resend code'}
        </button>
      </div>

      <div className="auth-box-footer text-center">
        <Link to="/auth/login" className="back-link">
          ← Back to Sign In
        </Link>
      </div>
    </div>
  );
};
