import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { GoogleSignInButton } from './components/common/GoogleSignInButton';
import { DesktopConnect, DesktopPage } from './pages/public/DesktopPage';
import { ToastProvider } from './context/ToastContext';

// Layouts
import { PublicLayout } from './layouts/PublicLayout';
import { AuthLayout } from './layouts/AuthLayout';
import './styles/arenaWorkspace.css';
import { DashboardLayout } from './layouts/DashboardLayout';

// Auth Pages
import { LoginRootPage } from './pages/auth/LoginRootPage';
import { SignupPage } from './pages/auth/SignupPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { OnboardingPage } from './pages/auth/OnboardingPage';

// Public Marketing Pages
import { HomePage } from './pages/public/HomePage';
import { FeaturesPage } from './pages/public/FeaturesPage';
import { HowItWorksPage } from './pages/public/HowItWorksPage';
import { ModelsPage } from './pages/public/ModelsPage';
import { PricingPage } from './pages/public/PricingPage';
import { AboutPage } from './pages/public/AboutPage';
import { FaqPage } from './pages/public/FaqPage';
import { ContactPage } from './pages/public/ContactPage';
import { PrivacyPage } from './pages/public/PrivacyPage';
import { TermsPage } from './pages/public/TermsPage';
import { RefundPolicyPage } from './pages/public/RefundPolicyPage';
import { CookiePolicyPage } from './pages/public/CookiePolicyPage';

// App / Dashboard Pages
import { DashboardHome } from './pages/app/DashboardHome';
import { WarRoomPage } from './pages/app/WarRoomPage';
import { ArenaNewPage } from './pages/app/ArenaNewPage';
import { ArenaViewPage } from './pages/app/ArenaViewPage';
import { HistoryPage } from './pages/app/HistoryPage';
import { SavedAnswersPage } from './pages/app/SavedAnswersPage';
import { AppModelsPage } from './pages/app/AppModelsPage';
import { UsagePage } from './pages/app/UsagePage';
import { BillingPage } from './pages/app/BillingPage';
import { BillingManagePage } from './pages/app/BillingManagePage';
import { BillingInvoicesPage } from './pages/app/BillingInvoicesPage';
import { BillingUpgradePage } from './pages/app/BillingUpgradePage';
import { ProfileSettings } from './pages/app/ProfileSettings';
import { SecuritySettings } from './pages/app/SecuritySettings';
import { PreferencesSettings } from './pages/app/PreferencesSettings';

// Checkout Pages
import { CheckoutPage } from './pages/checkout/CheckoutPage';
import { CheckoutSuccessPage } from './pages/checkout/CheckoutSuccessPage';
import { CheckoutCancelledPage } from './pages/checkout/CheckoutCancelledPage';
import { CheckoutFailedPage } from './pages/checkout/CheckoutFailedPage';

// Error 404
import { NotFoundPage } from './pages/NotFoundPage';

function AccountStatus() {
  const { authConfig, user, loading, logout } = useAuth();
  const [notice, setNotice] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  if (authConfig.google_enabled) {
    if (user) return <section className="auth-box">
      <h1 className="auth-title">Welcome, {user.name}</h1>
      <p className="auth-sub">Signed in with Google as {user.email}</p>
      <p className="auth-sub">{authConfig.free_battles ? 'Start a free debate or return to your battle history.' : 'Try a sample debate while live battles are paused.'}</p>
      <div style={{ display: 'grid', gap: 16 }}>
        {authConfig.free_battles && <Link to="/app/arena/new" className="studio-primary" style={{ color: '#181329' }}>Start a free battle</Link>}
        {authConfig.free_battles && <Link to="/app/history" className="studio-secondary">Battle history</Link>}
        <Link to="/download" className="studio-secondary">Download for Windows</Link>
        <Link to="/home" className="studio-primary" style={{ color: '#181329' }}>Explore the examples</Link>
        <button type="button" className="studio-secondary" disabled={busy} onClick={async () => {
          setBusy(true);
          try { await logout(); setNotice('You have signed out.'); }
          catch { setNotice('Sign-out could not be confirmed. Please retry.'); }
          finally { setBusy(false); }
        }}>{busy ? 'Signing out…' : 'Sign out'}</button>
      </div>
      {notice && <p className="auth-status-note" role="status">{notice}</p>}
    </section>;
    return <section className="auth-box">
      <h1 className="auth-title">Sign in to Sangram AI</h1>
      <p className="auth-sub">New here? Continuing with Google creates your free account. Returning users will sign in to their existing account.</p>
      <GoogleSignInButton autoRedirect={false} disabled={loading} />
      {notice && <p className="auth-status-note" role="status">{notice}</p>}
      <p className="auth-box-footer">Review our <Link to="/privacy">Privacy Policy</Link> and <Link to="/terms">Terms</Link>.</p>
      <p className="auth-box-footer"><Link to="/home">Explore the examples without signing in</Link></p>
    </section>;
  }
  return <section className="auth-box">
    <h1 className="auth-title">Public preview</h1>
    <p className="auth-sub">Sign-up, Google sign-in, email verification and live battles are paused. Explore a sample debate and change the assumptions to see how the conclusion shifts.</p>
    <Link to="/home" className="studio-primary" style={{ marginTop: 24 }}>Explore the examples</Link>
  </section>
}

function FreeArena() {
  const { user } = useAuth();
  if (!user) return <AuthLayoutForBattle />;
  return <div className="aw-shell dashboard-shell free-arena">
    <nav aria-label="Free arena">
      <Link to="/home">Sangram AI</Link><Link to="/app/arena/new">New battle</Link>
      <Link to="/app/history">History</Link><Link to="/account">My account</Link>
      <Link to="/download">Download</Link>
    </nav>
    <main><Outlet /></main>
  </div>
}

function AuthLayoutForBattle() {
  return <div className="auth-layout"><main className="auth-main">
    <div className="auth-container"><AccountStatus /></div>
  </main></div>
}

function AppRoutes() {
  const { authConfig, loading } = useAuth();
  if (!authConfig.email_delivery && loading) return <main role="status" className="cx-loading"><img alt="Loading Sangram AI" src="/favicon.png" width="52" height="52" /></main>;
  if (!authConfig.email_delivery || authConfig.email_delivery === 'paused') return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/features" element={<FeaturesPage />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/models" element={<ModelsPage />} />
        <Route path="/download" element={<DesktopPage />} />
        <Route path="/desktop/connect" element={<DesktopConnect />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/refund-policy" element={<RefundPolicyPage />} />
        <Route path="/cookie-policy" element={<CookiePolicyPage />} />
        <Route path="/cookies" element={<CookiePolicyPage />} />
      </Route>
      {authConfig.free_battles && <Route path="/app" element={<FreeArena />}>
        <Route index element={<ArenaNewPage />} />
        <Route path="arena" element={<ArenaNewPage />} />
        <Route path="arena/new" element={<ArenaNewPage />} />
        <Route path="arena/:id" element={<ArenaViewPage />} />
        <Route path="history" element={<HistoryPage />} />
      </Route>}
      <Route element={<AuthLayout />}>
        <Route path="*" element={<AccountStatus />} />
      </Route>
    </Routes>
  );
  return <StandardRoutes />;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter><AppRoutes /></BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}

function StandardRoutes() {
  return (
          <Routes>
            {/* Root Route: Branded Sangram AI Login Experience with Animated Arena & Form Reveal */}
            <Route path="/" element={<LoginRootPage />} />
            <Route path="/auth/login" element={<LoginRootPage />} />

            {/* Standard Auth Routes (Wrapped in AuthLayout) */}
            <Route element={<AuthLayout />}>
              <Route path="/auth/signup" element={<SignupPage />} />
              <Route path="/auth/verify-email" element={<VerifyEmailPage />} />
              <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
            </Route>

            <Route path="/onboarding" element={<OnboardingPage />} />

            {/* Public Marketing Website (Wrapped in PublicLayout) */}
            <Route element={<PublicLayout />}>
              <Route path="/home" element={<HomePage />} />
              <Route path="/features" element={<FeaturesPage />} />
              <Route path="/how-it-works" element={<HowItWorksPage />} />
              <Route path="/models" element={<ModelsPage />} />
              <Route path="/download" element={<DesktopPage />} />
              <Route path="/desktop/connect" element={<DesktopConnect />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/faq" element={<FaqPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/refund-policy" element={<RefundPolicyPage />} />
              <Route path="/cookie-policy" element={<CookiePolicyPage />} />
              <Route path="/cookies" element={<CookiePolicyPage />} />
            </Route>

            {/* SaaS Dashboard Shell (Wrapped in DashboardLayout) */}
            <Route path="/app" element={<DashboardLayout />}>
              <Route index element={<ArenaNewPage />} />
              <Route path="dashboard" element={<DashboardHome />} />
              <Route path="war-room" element={<WarRoomPage />} />
              <Route path="arena" element={<ArenaNewPage />} />
              <Route path="arena/new" element={<ArenaNewPage />} />
              <Route path="arena/:id" element={<ArenaViewPage />} />
              <Route path="history" element={<HistoryPage />} />
              <Route path="saved" element={<SavedAnswersPage />} />
              <Route path="models" element={<AppModelsPage />} />
              <Route path="usage" element={<UsagePage />} />
              <Route path="billing" element={<BillingPage />} />
              <Route path="billing/manage" element={<BillingManagePage />} />
              <Route path="billing/invoices" element={<BillingInvoicesPage />} />
              <Route path="billing/upgrade" element={<BillingUpgradePage />} />
              <Route path="settings" element={<Navigate to="/app/settings/profile" replace />} />
              <Route path="settings/profile" element={<ProfileSettings />} />
              <Route path="settings/security" element={<SecuritySettings />} />
              <Route path="settings/preferences" element={<PreferencesSettings />} />
            </Route>

            {/* Checkout Flow */}
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/checkout/success" element={<CheckoutSuccessPage />} />
            <Route path="/checkout/cancelled" element={<CheckoutCancelledPage />} />
            <Route path="/checkout/failed" element={<CheckoutFailedPage />} />

            {/* 404 Catch-All */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
  );
}
