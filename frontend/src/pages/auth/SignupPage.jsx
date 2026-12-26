import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Logo } from '../../components/common/Logo';
import { GoogleSignInButton } from '../../components/common/GoogleSignInButton';
import { LocalDemoNotice } from '../../components/LocalDemoNotice';
import { workspaceReturnFromState, workspaceStep } from '../../utils/workspaceReturn';

export const SignupPage = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { signup, loginWithGoogle, authConfig } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { state } = useLocation();
  const intent = workspaceReturnFromState(state);

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Please provide your full name.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter a secure password.');
      return;
    }
    if (password.length < 8) {
      setError('Password must contain at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!termsAccepted) {
      setError('Please agree to the Terms of Service and Privacy Policy.');
      return;
    }

    try {
      setLoading(true);
      const profile = await signup({ name, email, password });
      showToast('Check your email for the verification code.', 'success');
      const next = workspaceStep(profile, intent);
      navigate(next.to, { replace: true, state: next.state });
    } catch (err) {
      setError(err.message || 'Signup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-box animate-scale-in">
      <LocalDemoNotice />
      <div className="auth-box-header">
        <div className="flex justify-center mb-3">
          <Logo size="md" showWordmark={true} href="/home" />
        </div>
        <h2 className="auth-title">Create your workspace</h2>
        <p className="auth-sub">Bring different minds into your arena. Free tier included.</p>
      </div>

      {error && (
        <div className="auth-alert error-alert" role="alert">
          <span>⚠ {error}</span>
        </div>
      )}

      <form onSubmit={handleSignup} className="auth-form" noValidate>
        <Input
          label="Full Name"
          type="text"
          placeholder="Alex Vance"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <Input
          label="Work Email"
          type="email"
          placeholder="alex@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Input
          label="Password"
          type="password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <Input
          label="Confirm Password"
          type="password"
          placeholder="Repeat password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />

        <div className="terms-checkbox-row">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
            />
            <span>
              I agree to the <Link to="/terms" target="_blank">Terms of Service</Link> and{' '}
              <Link to="/privacy" target="_blank">Privacy Policy</Link>
            </span>
          </label>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full mt-2"
          loading={loading}
        >
          Create Free Account
        </Button>
      </form>

      {authConfig.google_enabled && <div className="auth-divider"><span>OR</span></div>}

      <GoogleSignInButton text="Continue with Google" onSuccess={async (credential) => {
        const profile = await loginWithGoogle(credential);
        showToast('Signed in with Google.', 'success');
        const next = workspaceStep(profile, intent);
        navigate(next.to, { replace: true, state: next.state });
      }} />

      {authConfig.sms_enabled && <p className="auth-status-note">
        After email verification, you can link a mobile number in Security Settings.
      </p>}

      <div className="auth-box-footer">
        <span>Already have an account? </span>
        <Link to="/auth/login" state={{ workspaceReturn: intent }} className="auth-action-link">
          Sign In
        </Link>
      </div>
    </div>
  );
};
