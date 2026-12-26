import React, { useState } from 'react';
import { Link, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../../components/common/Input';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Logo } from '../../components/common/Logo';
import { authApi } from '../../services/api';
import { workspaceReturnFromState, workspaceStep } from '../../utils/workspaceReturn';

export const VerifyEmailPage = () => {
  const { user, setUser, authConfig, loading: authLoading } = useAuth();
  const { state } = useLocation();
  const intent = workspaceReturnFromState(state, user?.onboarding_completed ? '/app/arena' : '/app');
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
      const verifiedProfile = { ...user, email_verified: true };
      setUser(verifiedProfile);
      showToast('Email verified successfully.', 'success');
      const next = workspaceStep(verifiedProfile, intent);
      navigate(next.to, { replace: true, state: next.state });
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

  if (authLoading) return <p role="status">Loading your account…</p>;
  if (!user || user.email_verified === true) {
    const next = workspaceStep(user, intent);
    return <Navigate to={next.to} replace state={next.state} />;
  }

  return (
    <div className="auth-box animate-scale-in">
      <div className="auth-box-header text-center">
        <div className="flex justify-center mb-3">
          <Logo size="md" showWordmark={true} href="/home" />
        </div>
        <h2 className="auth-title">Verify your email</h2>
        <p className="auth-sub">
          Enter the six-digit code for {user.email}. {authConfig.email_delivery === 'file'
            ? 'On this local server, open the latest message in your Sangram AI mail folder.'
            : authConfig.email_delivery === 'console' ? 'Check the development server console.' : 'Check your email inbox.'}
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
        <Link to="/auth/login" state={{ workspaceReturn: intent }} className="back-link">
          ← Back to Sign In
        </Link>
      </div>
    </div>
  );
};
