import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useNavigate } from 'react-router-dom';

const GIS_LOAD_TIMEOUT_MS = 6000;

export const GoogleSignInButton = ({
  text = 'Continue with Google',
  onSuccess,
  disabled = false,
  autoRedirect = true,
}) => {
  const wrapperRef = useRef(null);
  const buttonRef = useRef(null);
  const onSuccessRef = useRef(onSuccess);
  const { loginWithGoogle, authConfig } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [scriptStatus, setScriptStatus] = useState('checking'); // checking | ready | blocked | missing_config
  const [notice, setNotice] = useState('');

  onSuccessRef.current = onSuccess;

  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const configured = Boolean(googleClientId);
  const serverReady = authConfig?.google_enabled !== false;

  const handleCredentialResponse = async (response) => {
    if (!response || !response.credential) {
      setNotice('Google sign-in was cancelled. You can try again or use email login.');
      return;
    }

    setNotice('');
    try {
      setLoading(true);
      if (onSuccessRef.current) {
        await onSuccessRef.current(response.credential);
      } else {
        await loginWithGoogle(response.credential);
        showToast('Signed in with Google.', 'success');
        if (autoRedirect) navigate('/app');
      }
    } catch (err) {
      setNotice(err.message || 'Google sign-in failed. You can still sign in with email.');
      showToast(err.message || 'Google sign-in failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!configured) {
      setScriptStatus('missing_config');
      return undefined;
    }

    let cancelled = false;
    let pollTimer = null;
    let timeoutTimer = null;

    const renderGsi = () => {
      if (cancelled || !window.google?.accounts?.id || !buttonRef.current) return;
      try {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: handleCredentialResponse,
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        const containerWidth = wrapperRef.current?.clientWidth || 320;
        const clampedWidth = Math.max(200, Math.min(400, Math.floor(containerWidth)));
        buttonRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'left',
          width: clampedWidth,
        });
        setScriptStatus('ready');
      } catch {
        setScriptStatus('blocked');
        setNotice('Google sign-in could not be initialized. Please use email login instead.');
      }
    };

    const gsiScript = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
    const handleScriptError = () => {
      if (cancelled) return;
      setScriptStatus('blocked');
      setNotice('Google sign-in script was blocked or failed to load. Email login remains available.');
    };
    if (gsiScript) gsiScript.addEventListener('error', handleScriptError);

    if (window.google?.accounts?.id) {
      renderGsi();
    } else {
      setScriptStatus('checking');
      pollTimer = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(pollTimer);
          clearTimeout(timeoutTimer);
          renderGsi();
        }
      }, 200);

      timeoutTimer = setTimeout(() => {
        if (!cancelled && !window.google?.accounts?.id) {
          clearInterval(pollTimer);
          setScriptStatus('blocked');
          setNotice('Google sign-in is unavailable (script blocked or offline). Please continue with email.');
        }
      }, GIS_LOAD_TIMEOUT_MS);
    }

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (gsiScript) gsiScript.removeEventListener('error', handleScriptError);
    };
  }, [googleClientId, configured]);

  const handleFallbackClick = () => {
    if (!configured || !serverReady) {
      setNotice('Google sign-in is not configured on this environment. Please use email login.');
      showToast('Google sign-in is not configured. Please use email login.', 'warn');
      return;
    }
    if (scriptStatus === 'blocked') {
      setNotice('Google sign-in could not load (blocked by browser or network). Please continue with email.');
      return;
    }
    if (window.google?.accounts?.id) {
      try {
        window.google.accounts.id.prompt((notification) => {
          if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
            setNotice('Google sign-in was dismissed or cancelled. You can try again or use email.');
          }
        });
      } catch {
        setNotice('Google sign-in could not open. Please continue with email.');
      }
    } else {
      setNotice('Google sign-in is still loading. Please try again in a moment.');
    }
  };

  return (
    <div ref={wrapperRef} className="google-auth-wrapper w-full my-3">
      {configured && scriptStatus !== 'blocked' && !disabled && !loading && (
        <div ref={buttonRef} className="gis-rendered-container w-full" />
      )}

      {(!configured || scriptStatus === 'blocked' || scriptStatus === 'checking' || disabled || loading) && (
        <button
          type="button"
          onClick={handleFallbackClick}
          className="google-auth-btn w-full"
          disabled={loading || disabled}
          aria-label={text}
        >
          <svg className="google-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span className="google-text">{loading ? 'Connecting to Google...' : text}</span>
        </button>
      )}

      {notice && (
        <p className="auth-status-note" role="status" aria-live="polite">
          {notice}
        </p>
      )}
    </div>
  );
};
