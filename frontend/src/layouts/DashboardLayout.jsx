import React, { useEffect, useState } from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { StudioIcon } from '../components/ArenaStudio';
import { Logo } from '../components/common/Logo';

export const DashboardLayout = () => {
  const { user, logout, loading } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    document.getElementById('dashboard-close-menu')?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        document.getElementById('dashboard-menu-toggle')?.focus();
      } else if (event.key === 'Tab') {
        const menu = document.getElementById('workspace-nav');
        const focusable = [...(menu?.querySelectorAll('a[href], button:not([disabled])') || [])]
          .filter((element) => element.getClientRects().length > 0);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [sidebarOpen]);

  const handleLogout = async () => {
    try { await logout(); } finally { navigate('/auth/login'); }
  };

  if (loading) return <div className="arena-loading-screen py-16 text-center"><div className="btn-spinner mx-auto mb-4" /><p className="text-muted">Loading your workspace…</p></div>;
  if (!user) return <Navigate to="/auth/login" replace state={{ from: location.pathname + location.search + location.hash }} />;

  const getBreadcrumb = () => {
    const parts = location.pathname.split('/').filter(Boolean);
    if (parts.length <= 1) return 'Workspace / Dashboard';
    const sub = parts[1];
    switch (sub) {
      case 'arena':
        return 'Workspace / Arena';
      case 'war-room':
        return 'Workspace / War Room';
      case 'history':
        return 'Workspace / Battle History';
      case 'saved':
        return 'Workspace / Saved Answers';
      case 'models':
        return 'Workspace / Models';
      case 'usage':
        return 'Account / Usage';
      case 'billing':
        return 'Account / Billing & Plans';
      case 'settings':
        return 'Account / Settings';
      default:
        return 'Workspace / Dashboard';
    }
  };

  const navItems = [
    { label: 'AI Arena', path: '/app/arena', icon: 'arena' },
    { label: 'War Room', path: '/app/war-room', icon: 'war' },
    { label: 'Dashboard', path: '/app', icon: 'dashboard', end: true },
    { label: 'History', path: '/app/history', icon: 'history' },
    { label: 'Saved Answers', path: '/app/saved', icon: 'saved' },
    { label: 'Models', path: '/app/models', icon: 'models' },
    { label: 'Usage', path: '/app/usage', icon: 'usage' },
    { label: 'Billing', path: '/app/billing', icon: 'billing' },
    { label: 'Settings', path: '/app/settings/profile', icon: 'settings' }
  ];

  return (
    <div className="dashboard-shell">
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="dashboard-mobile-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Modern Compact Sidebar */}
      <aside id="workspace-nav" aria-label="Workspace navigation" className={`dashboard-sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-inner">
          {/* Header Brand */}
          <div className="sidebar-brand">
            <Logo size="sm" href="/app" />
            <button
              type="button"
              className="sidebar-close-btn"
              id="dashboard-close-menu"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
            >
              ×
            </button>
          </div>

          {/* Primary Action */}
          <div className="sidebar-cta-block">
            <Link to="/app/arena" onClick={() => setSidebarOpen(false)} className="studio-new-debate">
              <StudioIcon name="plus" /> New debate
            </Link>
          </div>

          {/* Navigation Links */}
          <div className="sidebar-scrollable">
            <nav className="sidebar-nav" aria-label="Application navigation">
              {navItems.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.end}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                >
                  <span className="sidebar-nav-icon"><StudioIcon name={item.icon} size={18} /></span>
                  <span className="sidebar-nav-label">{item.label}</span>
                </NavLink>
              ))}
            </nav>

            <div className="sidebar-marketing-link">
              <Link to="/home" className="external-portal-btn">
                <span>← Public Website</span>
                <span className="portal-arrow">↗</span>
              </Link>
            </div>
          </div>

          {/* User Profile Bar */}
          <div className="sidebar-user-card">
            <div className="user-info-row">
              <div className="user-avatar-circle">
                {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
              </div>
              <div className="user-meta">
                <span className="user-name">{user.name}</span>
                <span className="user-tier">{user.tier || 'Free'} plan</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="logout-btn"
              title="Sign Out"
              aria-label="Sign Out"
            >
              ⎋
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <div className="dashboard-main-wrapper">
        {/* Sticky Top Bar */}
        <header className="dashboard-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="topbar-hamburger"
              id="dashboard-menu-toggle"
              aria-expanded={sidebarOpen}
              aria-controls="workspace-nav"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              ☰
            </button>
            <span className="crumb-segment">{getBreadcrumb()}</span>
          </div>

          <div className="topbar-right">
            <div className="dialectic-status-pill">
              <span className="status-live-dot"></span>
              <span>Sangram AI Workspace</span>
            </div>
            <Link to="/app/billing" className="upgrade-pill-btn">
              {user.tier?.toLowerCase() === 'free' ? 'View Plans' : (user.tier || 'Free') + ' Plan'}
            </Link>
            <Link to="/app/settings/profile" className="topbar-avatar" title="Settings">
              <div className="avatar-img-circle">
                {user?.name ? user.name.charAt(0).toUpperCase() : 'A'}
              </div>
            </Link>
          </div>
        </header>

        {/* Dynamic Route Content */}
        <main className="dashboard-content-area">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
