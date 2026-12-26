import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Logo } from '../../components/common/Logo';
import { GoogleSignInButton } from '../../components/common/GoogleSignInButton';
import { MobileOtpLogin } from '../../components/common/MobileOtpLogin';
import { ArenaStudio, StudioIcon } from '../../components/ArenaStudio';
import { LocalDemoNotice } from '../../components/LocalDemoNotice';
import { workspaceReturnFromState, workspaceStep } from '../../utils/workspaceReturn';

export const LoginRootPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login, loginWithGoogle, authConfig } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { state } = useLocation();
  const intent = workspaceReturnFromState(state);
  const continueWith = (profile) => {
    const next = workspaceStep(profile, intent);
    navigate(next.to, { replace: true, state: next.state });
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    setError('');

    if (!email) {
      setError('Please enter your email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    try {
      setLoading(true);
      const profile = await login({ email, password });
      showToast('Welcome to Sangram AI Arena!', 'success');
      continueWith(profile);
    } catch (err) {
      setError(err.message || 'Failed to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="studio-entry">
      <header className="studio-entry-header">
        <Logo size="md" href="/home" />
        <Link to="/home" className="studio-secondary">Explore Sangram <StudioIcon name="arrow" size={16} /></Link>
      </header>
      <main className="studio-entry-main">
        <section className="studio-entry-intro">
          <p className="studio-kicker"><span /> The multi-model workspace</p>
          <h1>Different minds.<br /><em>One arena.</em></h1>
          <p className="studio-hero-sub">Compare two models, follow the disagreement, and read one synthesis.</p>
          <ArenaStudio interactive={false} />
        </section>
        <section className="root-form-stage">
          <div className="login-card-panel studio-login-panel">
            <LocalDemoNotice />
            <div className="form-header">
              <h2 className="form-title">Sign in</h2>
              <p className="form-subtitle">Continue to your Sangram AI workspace.</p>
            </div>

            {error && (
              <div className="auth-alert error-alert" role="alert">
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSignIn} className="auth-form-fields" noValidate>
              <Input
                label="Email"
                autoComplete="email"
                type="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <div className="password-group">
                <Input
                  label="Password"
                  autoComplete="current-password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <div className="forgot-link-row">
                  <Link to="/auth/forgot-password" className="text-link-sm">
                    Forgot password?
                  </Link>
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full submit-auth-btn"
                loading={loading}
              >
                Sign in
              </Button>
            </form>

            {(authConfig.google_enabled || authConfig.sms_enabled) && <div className="auth-divider"><span>OR</span></div>}

            <GoogleSignInButton text="Continue with Google" onSuccess={async (credential) => {
              const profile = await loginWithGoogle(credential);
              showToast('Signed in with Google.', 'success');
              continueWith(profile);
            }} />

            {authConfig.sms_enabled && <MobileOtpLogin onAuthenticated={continueWith} />}

            <div className="auth-card-footer">
              <span>Don't have an account? </span>
              <Link to="/auth/signup" state={{ workspaceReturn: intent }} className="auth-action-link">
                Create free account
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Root Experience Footer */}
      <footer className="studio-entry-footer">
        <span className="prototype-disclaimer">Different Minds. One Arena.</span>
        <div className="root-legal-links">
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/how-it-works">How It Works</Link>
          <Link to="/contact">Support</Link>
        </div>
      </footer>
    </div>
  );
};

