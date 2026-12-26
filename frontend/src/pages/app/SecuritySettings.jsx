import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Input } from '../../components/common/Input';
import { GoogleSignInButton } from '../../components/common/GoogleSignInButton';
import { authApi, userApi } from '../../services/api';

import { COUNTRY_CODES } from '../../components/common/MobileOtpLogin';

export const SecuritySettings = () => {
  const { user, authConfig, refreshProfile } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);

  // Google account linking state
  const [googleLinkPassword, setGoogleLinkPassword] = useState('');
  const [googleLinkError, setGoogleLinkError] = useState('');

  // Mobile number linking state
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [usedGoogle, setUsedGoogle] = useState(false);
  const [mobileProofPassword, setMobileProofPassword] = useState('');
  const [mobileOtp, setMobileOtp] = useState('');
  const [mobileStep, setMobileStep] = useState('form'); // form | otp
  const [mobileMasked, setMobileMasked] = useState('');
  const [mobileResendSeconds, setMobileResendSeconds] = useState(0);
  const [mobileLoading, setMobileLoading] = useState(false);
  const [mobileError, setMobileError] = useState('');

  const { showToast } = useToast();

  useEffect(() => {
    userApi.sessions().then(setSessions).catch((err) => showToast(err.message, 'error'));
  }, []);

  useEffect(() => {
    if (mobileResendSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setMobileResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [mobileResendSeconds]);

  const handlePasswordUpdate = async (e) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      showToast('New password must be at least 8 characters.', 'warn');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('Passwords do not match.', 'error');
      return;
    }

    setLoading(true);
    try {
      await userApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLink = async (credential) => {
    setGoogleLinkError('');
    if (!googleLinkPassword) {
      setGoogleLinkError('Enter your current password first to prove account ownership.');
      throw new Error('Enter your current password first.');
    }
    await authApi.googleLink(credential, googleLinkPassword);
    setGoogleLinkPassword('');
    await refreshProfile();
    showToast('Google account linked.', 'success');
  };

  const sendMobileLinkOtp = async ({ passwordOverride, googleCredential } = {}) => {
    setMobileError('');
    const cleaned = phoneNumber.replace(/[\s\-().]+/g, '');
    if (!cleaned || !/^[0-9]{6,14}$/.test(cleaned)) {
      setMobileError('Enter a valid mobile number using digits only.');
      return;
    }
    const payload = { country_code: countryCode, number: cleaned };
    if (googleCredential) {
      payload.google_credential = googleCredential;
    } else {
      const pw = passwordOverride ?? mobileProofPassword;
      if (!pw) {
        setMobileError('Confirm your identity with your current password or Google sign-in.');
        return;
      }
      payload.password = pw;
    }
    try {
      setMobileLoading(true);
      const res = await authApi.mobileLinkSend(payload);
      setMobileMasked(res?.phone_masked || 'your number');
      setUsedGoogle(Boolean(googleCredential));
      setMobileStep('otp');
      setMobileOtp('');
      setMobileResendSeconds(res?.resend_after_seconds || authConfig?.otp_resend_cooldown_seconds || 60);
      showToast('Verification code sent to your mobile number.', 'success');
    } catch (err) {
      setMobileError(err.message || 'Could not send verification code.');
    } finally {
      setMobileLoading(false);
    }
  };

  const verifyMobileLinkOtp = async (e) => {
    e.preventDefault();
    setMobileError('');
    if (!/^[0-9]{6}$/.test(mobileOtp)) {
      setMobileError('Enter the 6-digit verification code.');
      return;
    }
    try {
      setMobileLoading(true);
      const cleaned = phoneNumber.replace(/[\s\-().]+/g, '');
      await authApi.mobileLinkVerify(countryCode, cleaned, mobileOtp);
      setMobileOtp('');
      setMobileProofPassword('');
      setMobileStep('form');
      await refreshProfile();
      showToast('Mobile number verified and linked.', 'success');
    } catch (err) {
      setMobileError(err.message || 'Invalid or expired verification code.');
    } finally {
      setMobileLoading(false);
    }
  };

  const smsEnabled = Boolean(authConfig?.sms_enabled);

  return (
    <div className="settings-page-view">
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Settings & Configuration</h1>
          <p className="page-sub">Manage your account credentials, security parameters, and dialectic preferences.</p>
        </div>
      </div>

      <div className="settings-nav-tabs mt-6">
        <NavLink to="/app/settings/profile" className={({ isActive }) => `tab-link ${isActive ? 'active' : ''}`}>
          Profile
        </NavLink>
        <NavLink to="/app/settings/security" className={({ isActive }) => `tab-link ${isActive ? 'active' : ''}`}>
          Security
        </NavLink>
        <NavLink to="/app/settings/preferences" className={({ isActive }) => `tab-link ${isActive ? 'active' : ''}`}>
          Preferences
        </NavLink>
      </div>

      <div className="security-cards-stack mt-6">
        {/* Password Update Card */}
        <Card className="settings-panel-card">
          <h3 className="panel-title">Change Password</h3>
          <p className="panel-desc text-muted">Ensure your account is using a long, random passphrase.</p>

          <form onSubmit={handlePasswordUpdate} className="mt-6 max-w-lg">
            <Input
              label="Current Password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
            <Input
              label="New Password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <Input
              label="Confirm New Password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />

            <Button type="submit" variant="primary" loading={loading} className="mt-2">
              Update Password
            </Button>
          </form>
        </Card>

        {/* Mobile Number Linking Card */}
        <Card className="settings-panel-card mt-6">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="panel-title">Mobile Number (SMS OTP Login)</h3>
              <p className="panel-desc text-muted">
                Link a unique verified mobile number so you can sign in with a one-time SMS code.
              </p>
            </div>
            {user?.phone_verified && (
              <span className="active-pill">Verified</span>
            )}
          </div>

          {user?.phone_verified && (
            <p className="mt-4 text-sm">
              Linked number: <strong>{user.phone_masked}</strong>
            </p>
          )}

          {!user?.email_verified ? (
            <p className="auth-status-note mt-4" role="status">
              Verify your email address before linking a mobile number.{' '}
              <Link to="/auth/verify-email" className="auth-action-link">Verify email</Link>
            </p>
          ) : !smsEnabled ? (
            <p className="auth-status-note mt-4" role="status">
              Mobile verification is currently disabled because SMS delivery is not configured on this server.
            </p>
          ) : (
            <div className="mt-4 max-w-lg">
              {mobileError && (
                <div className="auth-alert error-alert" role="alert">
                  <span>{mobileError}</span>
                </div>
              )}

              {mobileStep === 'form' ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMobileLinkOtp();
                  }}
                  className="mobile-otp-form"
                  noValidate
                >
                  <div className="mobile-number-grid">
                    <div className="mobile-cc-field">
                      <label htmlFor="link-mobile-cc" className="field-label">Code</label>
                      <select
                        id="link-mobile-cc"
                        className="mobile-select"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        disabled={mobileLoading}
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                    <Input
                      id="link-mobile-number"
                      label={user?.phone_verified ? 'New mobile number' : 'Mobile number'}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      placeholder="9876543210"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      disabled={mobileLoading}
                      required
                    />
                  </div>

                  <Input
                    id="link-mobile-password"
                    label="Confirm current password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Required for password accounts"
                    value={mobileProofPassword}
                    onChange={(e) => setMobileProofPassword(e.target.value)}
                    disabled={mobileLoading}
                  />

                  <Button type="submit" variant="primary" loading={mobileLoading}>
                    Send verification code
                  </Button>

                  {user?.google_linked && (
                    <div className="mt-3">
                      <p className="auth-status-note">Or confirm identity with your linked Google account:</p>
                      <GoogleSignInButton
                        text="Confirm with Google & send code"
                        autoRedirect={false}
                        disabled={mobileLoading}
                        onSuccess={(credential) => sendMobileLinkOtp({ googleCredential: credential })}
                      />
                    </div>
                  )}
                </form>
              ) : (
                <form onSubmit={verifyMobileLinkOtp} className="mobile-otp-form" noValidate>
                  <div className="mobile-edit-row">
                    <span className="mobile-target-hint">Code sent to {mobileMasked}</span>
                    <button
                      type="button"
                      className="text-link-button"
                      onClick={() => {
                        setMobileStep('form');
                        setMobileOtp('');
                        setMobileError('');
                      }}
                      disabled={mobileLoading}
                    >
                      Edit number
                    </button>
                  </div>
                  <Input
                    id="link-mobile-otp"
                    autoFocus
                    label="6-digit verification code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={mobileOtp}
                    onChange={(e) => setMobileOtp(e.target.value.replace(/[^0-9]/g, ''))}
                    disabled={mobileLoading}
                    required
                  />
                  <Button type="submit" variant="primary" loading={mobileLoading} disabled={mobileOtp.length !== 6}>
                    Verify & Link Mobile
                  </Button>
                  <div className="mobile-resend-row">
                    {mobileResendSeconds > 0 ? (
                      <span className="auth-status-note" role="status">
                        Resend code in {mobileResendSeconds}s
                      </span>
                    ) : usedGoogle ? (
                      <div>
                        <p className="auth-status-note">Confirm with Google to resend the code.</p>
                        <GoogleSignInButton
                          autoRedirect={false}
                          disabled={mobileLoading}
                          onSuccess={(credential) => sendMobileLinkOtp({ googleCredential: credential })}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="text-link-button"
                        onClick={() => sendMobileLinkOtp()}
                        disabled={mobileLoading}
                      >
                        Resend code
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}
        </Card>

        {/* Google Account Linking Card */}
        {(authConfig.google_enabled || user?.google_linked) && <Card className="settings-panel-card mt-6">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="panel-title">Google Account</h3>
              <p className="panel-desc text-muted">
                Use the Google account that matches your verified email.
              </p>
            </div>
            {user?.google_linked && (
              <span className="active-pill">Linked</span>
            )}
          </div>

          {!user?.google_linked && !user?.email_verified && (
            <p className="auth-status-note">Verify your email before linking Google.</p>
          )}
          {!user?.google_linked && user?.email_verified && (
            <div className="mt-4 max-w-lg">
              {googleLinkError && (
                <div className="auth-alert error-alert" role="alert">
                  <span>{googleLinkError}</span>
                </div>
              )}
              <Input
                id="google-link-password"
                label="Current Password (required to link)"
                type="password"
                autoComplete="current-password"
                value={googleLinkPassword}
                onChange={(e) => setGoogleLinkPassword(e.target.value)}
              />
              <GoogleSignInButton
                text="Continue with Google"
                autoRedirect={false}
                onSuccess={handleGoogleLink}
              />
            </div>
          )}
        </Card>}

        {/* Two-Factor Authentication Card */}
        <Card className="settings-panel-card mt-6">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="panel-title">Two-Factor Authentication (2FA)</h3>
              <p className="panel-desc text-muted">
                Add an extra layer of security using an authenticator app (TOTP).
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled
            >
              Not available yet
            </Button>
          </div>
        </Card>

        {/* Active Sessions */}
        <Card className="settings-panel-card mt-6">
          <h3 className="panel-title">Active Sessions</h3>
          <p className="panel-desc text-muted">Devices logged into your Sangram AI workspace account.</p>

          <div className="sessions-list mt-4">
            <div className="session-item">
              <span className="session-icon">💻</span>
              <div className="session-info">
                <span className="device-name">{sessions[0]?.user_agent || 'Signed-in session'}</span>
                <span className="device-loc">{sessions[0]?.ip_address || 'Location unavailable'}</span>
              </div>
              <span className="active-pill">{sessions[0]?.is_current ? 'Current' : 'Active'}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};

