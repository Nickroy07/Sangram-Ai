import React, { useEffect, useRef, useState } from 'react'
import { NavLink, Link, Outlet, useLocation, useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { StudioIcon } from '../components/ArenaStudio'
import { Logo } from '../components/common/Logo'
import { battlesApi } from '../services/api'
import { workspaceReturnFromLocation, workspaceStep } from '../utils/workspaceReturn'
import { LocalDemoNotice } from '../components/LocalDemoNotice'

const navigation = [
  ['arena', 'Arena', 'arena'], ['history', 'History', 'history'], ['saved', 'Saved answers', 'saved'],
  ['dashboard', 'Dashboard', 'dashboard'], ['war-room', 'War Room', 'war'],
  ['models', 'Models', 'models'], ['usage', 'Usage', 'usage'], ['billing', 'Billing', 'billing'],
]

function Recent({ close }) {
  const [items, setItems] = useState(null)
  const { pathname } = useLocation()
  useEffect(() => {
    let active = true
    battlesApi.history(1, 5).then(data => {
      if (active) setItems((data.items || []).filter(b => b.id).slice(0, 5))
    }).catch(() => { if (active) setItems([]) })
    return () => { active = false }
  }, [pathname])
  return <section className="aw-recent" aria-label="Recent battles">
    <h2>Recent battles</h2>
    {!items ? <p>Loading…</p> : !items.length ? <Link to="/app/history" onClick={close}>View history</Link> :
      items.map(b => <Link key={b.id} onClick={close} title={b.title}
        to={'/app/arena/' + encodeURIComponent(b.id)}>{b.title || 'Untitled battle'}</Link>)}
  </section>
}

export function DashboardLayout() {
  const {user, logout, loading} = useAuth()
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const closeButton = useRef(null)
  const restoreFocus = useRef(false)
  const location = useLocation()
  const navigate = useNavigate()
  const active = location.pathname.split('/')[2] || 'arena'
  const title = navigation.find(([path]) => path === active)?.[1] || 'Settings'

  function close() {
    setOpen(false)
  }
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)')
    const reset = e => { if (e.matches) setOpen(false) }
    desktop.addEventListener('change', reset)
    return () => desktop.removeEventListener('change', reset)
  }, [])
  useEffect(() => {
    setOpen(false)
  }, [location.key])
  useEffect(() => {
    if (!open) {
      if (restoreFocus.current) trigger.current?.focus()
      restoreFocus.current = false
      return
    }
    restoreFocus.current = true
    // Wait for the menu to become visible and the page to become inert.
    const frame = requestAnimationFrame(() => {
      closeButton.current?.focus({ preventScroll: true })
    })
    const escape = e => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', escape)
    }
  }, [open])

  if (loading) return <div role="status" className="aw-wait">Loading your workspace…</div>
  if (!user || user.email_verified !== true || user.onboarding_completed !== true) {
    const next = workspaceStep(user, workspaceReturnFromLocation(location))
    return <Navigate to={next.to} replace state={next.state}/>
  }

  return <div className="dashboard-shell aw-shell">
    {open && <div className="aw-shade" aria-hidden="true" onClick={close}/>}
    <aside id="workspace-nav" aria-label="Workspace navigation"
      role={open ? 'dialog' : undefined} aria-modal={open || undefined} className={'aw-side' + (open ? ' aw-open' : '')}>
      <div className="aw-brand">
        <Logo size={34} href="/app"/>
        <button type="button" id="dashboard-close-menu" ref={closeButton} aria-label="Close sidebar" onClick={close}>×</button>
      </div>
      <Link className="aw-new" to="/app/arena/new" onClick={close}><StudioIcon name="plus"/> New battle</Link>
      <div className="aw-scroll">
        <nav aria-label="Workspace">
          {navigation.map(([path, label, icon]) =>
            <NavLink key={path} to={'/app/' + path} onClick={close}
              aria-current={active === path ? 'page' : undefined}
              className={active === path ? 'aw-current' : ''}>
              <StudioIcon name={icon} size={17}/>{label}
            </NavLink>)}
        </nav>
        <Link className="aw-public" to="/home">Public website</Link>
        <Recent key={user.id} close={close}/>
      </div>
      <div className="aw-account">
        <Link to="/app/settings/profile" onClick={close}><StudioIcon name="settings"/>Settings</Link>
        <button type="button" aria-label="Sign out" title="Sign out"
          onClick={async () => { try { await logout() } finally { navigate('/auth/login') } }}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5"/>
          </svg>
        </button>
      </div>
    </aside>
    <div className="aw-body" inert={open ? '' : undefined}>
      <header className="aw-top">
        <button type="button" id="dashboard-menu-toggle" aria-label="Open navigation menu" ref={trigger}
          aria-expanded={open} aria-controls="workspace-nav" onClick={() => setOpen(true)}>
          <svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M3 6h18M3 12h18M3 18h18"/>
          </svg>
        </button>
        <strong>{title}</strong>
        <span className="aw-beta">Free beta</span>
        <Link to="/app/settings/profile" className="aw-avatar" aria-label="Your profile">{user.name?.[0] || 'A'}</Link>
      </header>
      <LocalDemoNotice>Scripted responses and fictional account data stay in this browser. No AI provider is contacted.</LocalDemoNotice>
      <main className="aw-main"><Outlet/></main>
    </div>
  </div>
}
