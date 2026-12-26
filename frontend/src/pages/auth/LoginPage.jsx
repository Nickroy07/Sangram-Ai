import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Logo } from '../../components/common/Logo';
import { GoogleSignInButton } from '../../components/common/GoogleSignInButton';
import { MobileOtpLogin } from '../../components/common/MobileOtpLogin';
import { workspaceReturnFromState, workspaceStep } from '../../utils/workspaceReturn';

export const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login, loginWithGoogle } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { state } = useLocation();
  const intent = workspaceReturnFromState(state);
  const continueWith = profile => {
    const next = workspaceStep(profile, intent);
    navigate(next.to, { replace: true, state: next.state });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Please provide both your email and password.');
      return;
    }

    try {
      setLoading(true);
      const profile = await login({ email, password });
      showToast('Successfully signed in.', 'success');
      continueWith(profile);
    } catch (err) {
      setError(err.message || 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-box animate-scale-in">
      <div className="auth-box-header">
        <div className="flex justify-center mb-3">
          <Logo size="md" showWordmark={true} href="/home" />
        </div>
        <h2 className="auth-title">Welcome back</h2>
        <p className="auth-sub">Enter your credentials to access the Sangram AI arena.</p>
      </div>

      {error && (
        <div className="auth-alert error-alert" role="alert">
          <span>⚠ {error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-form" noValidate>
        <Input
          label="Email Address"
          type="email"
          placeholder="name@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <div className="password-wrapper">
          <Input
            label="Password"
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <div className="text-right">
            <Link to="/auth/forgot-password" className="text-link-sm">
              Forgot password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full mt-2"
          loading={loading}
        >
          Sign In
        </Button>
      </form>

      <div className="auth-divider">
        <span>OR</span>
      </div>

      <GoogleSignInButton
        text="Continue with Google"
        onSuccess={async (credential) => {
          const profile = await loginWithGoogle(credential);
          showToast('Signed in with Google.', 'success');
          continueWith(profile);
        }}
      />

      <MobileOtpLogin onAuthenticated={continueWith} />

      <div className="auth-box-footer">
        <span>Need an account? </span>
        <Link to="/auth/signup" state={{ workspaceReturn: intent }} className="auth-action-link">
          Create one now
        </Link>
      </div>
    </div>
  );
};

