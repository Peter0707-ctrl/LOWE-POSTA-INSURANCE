import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import {
  api,
  AuthoritySummary,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
  UserSummary,
} from './api/client'
import {
  AlertCircleIcon,
  AwardIcon,
  BarChartIcon,
  CalculatorIcon,
  CameraIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CreditCardIcon,
  DocumentIcon,
  HomeIcon,
  LogOutIcon,
  MenuIcon,
  MessageIcon,
  PackageIcon,
  QrCodeIcon,
  ScaleIcon,
  ShieldIcon,
  SlidersIcon,
  UserIcon,
  UsersIcon,
} from './components/Icons'
import { NetworkStatusBanner } from './components/NetworkStatusBanner'
import { NewYearWishes2027 } from './components/NewYearWishes2027'
import { NotificationProvider, useNotify } from './components/NotificationProvider'
import { canAccessSection, rbac } from './config/rbac'
import { Lang, t } from './i18n/translations'
import type { NavSection } from './pages/DashboardView'
import type { WorkspaceSection } from './pages/RoleWorkspacesPage'

const AccountSettingsPage = lazy(() =>
  import('./pages/AccountSettingsPage').then((m) => ({ default: m.AccountSettingsPage }))
)
const CustomerHandoverPage = lazy(() =>
  import('./pages/CustomerHandoverPage').then((m) => ({ default: m.CustomerHandoverPage }))
)
const DashboardView = lazy(() =>
  import('./pages/DashboardView').then((m) => ({ default: m.DashboardView }))
)
const EServicePage = lazy(() =>
  import('./pages/EServicePage').then((m) => ({ default: m.EServicePage }))
)
const IntegrationsPage = lazy(() =>
  import('./pages/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage }))
)
const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
)
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
)
const LowePortal = lazy(() =>
  import('./pages/LowePortal').then((m) => ({ default: m.LowePortal }))
)
const PostaPortal = lazy(() =>
  import('./pages/PostaPortal').then((m) => ({ default: m.PostaPortal }))
)
const PublicTrackPage = lazy(() =>
  import('./pages/PublicTrackPage').then((m) => ({ default: m.PublicTrackPage }))
)
const RoleWorkspacesPage = lazy(() =>
  import('./pages/RoleWorkspacesPage').then((m) => ({ default: m.RoleWorkspacesPage }))
)
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
)
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage }))
)
const UserManagementPage = lazy(() =>
  import('./pages/UserManagementPage').then((m) => ({ default: m.UserManagementPage }))
)
const VerifyPolicyPage = lazy(() =>
  import('./pages/VerifyPolicyPage').then((m) => ({ default: m.VerifyPolicyPage }))
)

function PageLoader({ lang }: { lang: Lang }) {
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <div className="page-loader-spinner" aria-hidden="true" />
      <span>{lang === 'sw' ? 'Inapakia...' : 'Loading...'}</span>
    </div>
  )
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('lipcams_lang') as Lang) || 'en')

  const changeLang = (next: Lang) => {
    setLang(next)
    localStorage.setItem('lipcams_lang', next)
  }

  return (
    <NotificationProvider lang={lang}>
      <NewYearWishes2027 />
      <NetworkStatusBanner lang={lang} />
      <AppContent lang={lang} changeLang={changeLang} />
    </NotificationProvider>
  )
}

function AppContent({ lang, changeLang }: { lang: Lang; changeLang: (next: Lang) => void }) {
  const { notifySuccess, notifyError, notifyWarning } = useNotify()
  const [user, setUser] = useState<UserSummary | null>(null)
  const [authority, setAuthority] = useState<AuthoritySummary | null>(null)
  const [demoMode, setDemoMode] = useState(false)
  const [personas, setPersonas] = useState<UserSummary[]>([])
  const [section, setSection] = useState<NavSection>('dashboard')
  const [verifyPolicyParam, setVerifyPolicyParam] = useState('')
  const [publicTrackMode, setPublicTrackMode] = useState(false)
  const [publicTrackParam, setPublicTrackParam] = useState('')
  const [guestPage, setGuestPage] = useState<'landing' | 'login' | 'verify' | 'eservice' | 'terms' | 'privacy'>('landing')

  const openGuestPage = (
    page: 'landing' | 'login' | 'verify' | 'eservice' | 'terms' | 'privacy',
    urlPath: string
  ) => {
    window.history.replaceState({}, '', urlPath)
    setGuestPage(page)
  }
  const [eserviceToken, setEserviceToken] = useState('')
  const [handoverToken, setHandoverToken] = useState('')
  const [handoverTracking, setHandoverTracking] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [booting, setBooting] = useState(true)
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)
  const [idleWarningSec, setIdleWarningSec] = useState<number | null>(null)
  const lastActivityRef = useRef<number>(Date.now())

  const IDLE_TIMEOUT_MS = 15 * 60 * 1000 // 15 minutes strict idle timeout
  const IDLE_WARN_MS = 14 * 60 * 1000 // Warn 60 seconds before expiry

  const forceLocalLogout = useCallback(
    (notice?: string) => {
      setStoredToken(null)
      setUser(null)
      setAuthority(null)
      setIdleWarningSec(null)
      setSection('dashboard')
      if (notice) {
        setSessionNotice(notice)
        setGuestPage('login')
        notifyWarning(notice, {
          title: lang === 'sw' ? 'Session Imefungwa' : 'Session Ended',
        })
      } else {
        setGuestPage('landing')
      }
    },
    [lang, notifyWarning]
  )

  const langRef = useRef<Lang>(lang)
  langRef.current = lang
  const forceLogoutRef = useRef(forceLocalLogout)
  forceLogoutRef.current = forceLocalLogout
  const isSignedIn = Boolean(user?.username)

  // Global 401 handler (revoked/expired session)
  useEffect(() => {
    setUnauthorizedHandler((reason) => {
      forceLogoutRef.current(reason)
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  // Client-side idle activity watcher + 60-second warning countdown (without resetting on lang/profile updates)
  useEffect(() => {
    if (!isSignedIn) {
      setIdleWarningSec(null)
      return
    }
    lastActivityRef.current = Date.now()

    const bumpActivity = () => {
      // Only silently reset timer if warning modal is not already showing
      if (Date.now() - lastActivityRef.current < IDLE_WARN_MS) {
        lastActivityRef.current = Date.now()
      }
    }

    const events: (keyof WindowEventMap)[] = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll']
    events.forEach((ev) => window.addEventListener(ev, bumpActivity, { passive: true }))

    const interval = window.setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current
      if (idleMs >= IDLE_TIMEOUT_MS) {
        window.clearInterval(interval)
        api.logout().catch(() => {})
        forceLogoutRef.current(
          langRef.current === 'sw'
            ? 'Kipindi chako kimeisha baada ya kutotumika kwa muda. Tafadhali ingia tena.'
            : 'Your session expired due to inactivity. Please sign in again.'
        )
      } else if (idleMs >= IDLE_WARN_MS) {
        setIdleWarningSec(Math.max(1, Math.ceil((IDLE_TIMEOUT_MS - idleMs) / 1000)))
      } else {
        setIdleWarningSec(null)
      }
    }, 1000)

    return () => {
      window.clearInterval(interval)
      events.forEach((ev) => window.removeEventListener(ev, bumpActivity))
    }
  }, [isSignedIn])

  const handleStaySignedIn = async () => {
    try {
      await api.pingSession()
      lastActivityRef.current = Date.now()
      setIdleWarningSec(null)
      notifySuccess(
        lang === 'sw'
          ? 'Muda wako wa matumizi umeongezwa.'
          : 'Your session has been extended.',
        { title: lang === 'sw' ? 'Muda Umeongezwa' : 'Session Extended' }
      )
    } catch {
      forceLocalLogout(
        lang === 'sw'
          ? 'Session imekwisha muda. Tafadhali ingia tena.'
          : 'Session has already expired. Please sign in again.'
      )
    }
  }

  useEffect(() => {
    const path = window.location.pathname
    if (path.startsWith('/handover/track/')) {
      const trk = path.replace(/^\/handover\/track\//, '').trim()
      if (trk) setHandoverTracking(trk)
    } else if (path.startsWith('/handover/')) {
      const tok = path.replace(/^\/handover\//, '').trim()
      if (tok) setHandoverToken(tok)
    } else if (path.startsWith('/track')) {
      const trk = decodeURIComponent(path.replace(/^\/track\/?/, '')).trim()
      setPublicTrackParam(trk)
      setPublicTrackMode(true)
    } else if (path.startsWith('/e-service/') || path.startsWith('/claim-verify/')) {
      const tok = path.replace(/^\/(e-service|claim-verify)\//, '').trim()
      if (tok) setEserviceToken(tok)
      setGuestPage('eservice')
    } else if (path.startsWith('/e-service')) {
      setGuestPage('eservice')
    } else if (path.startsWith('/privacy')) {
      setGuestPage('privacy')
    } else if (path.startsWith('/terms')) {
      setGuestPage('terms')
    } else if (path.startsWith('/verify')) {
      const maybeCode = path.replace(/^\/verify\/?/, '').trim()
      if (maybeCode) setVerifyPolicyParam(maybeCode)
      setSection('verify')
      setGuestPage('verify')
    } else if (path.startsWith('/login')) {
      setGuestPage('login')
    }

    const token = getStoredToken()
    if (!token) {
      setBooting(false)
      return
    }
    api
      .me()
      .then((res) => {
        setUser(res.user)
        setAuthority(res.authority)
        setDemoMode(res.demo_mode)
        if (res.demo_mode) {
          api
            .demoPersonas()
            .then((cfg) => setPersonas(cfg.personas))
            .catch(() => {})
        }
      })
      .catch(() => setStoredToken(null))
      .finally(() => setBooting(false))
  }, [])

  const handleAuth = (token: string, nextUser: UserSummary, isDemo: boolean) => {
    setStoredToken(token)
    setUser(nextUser)
    setDemoMode(isDemo)
    setSessionNotice(null)
    setIdleWarningSec(null)
    lastActivityRef.current = Date.now()
    setSection('dashboard')
    notifySuccess(
      lang === 'sw'
        ? `Karibu ${nextUser.full_name}. Umeingia kwenye mfumo wa LÖWE.`
        : `Welcome, ${nextUser.full_name}. You are now signed in to LÖWE.`,
      {
        title: lang === 'sw' ? 'Umeingia Kikamilifu' : 'Signed In',
        refCode: `${nextUser.role.replace(/_/g, ' ').toUpperCase()} · ${nextUser.portal.toUpperCase()}`,
      }
    )
    api
      .me()
      .then((res) => setAuthority(res.authority))
      .catch(() => setAuthority(null))
  }

  const handleDemoSwitch = async (username: string) => {
    try {
      const res = await api.demoSwitch(username)
      setStoredToken(res.access_token)
      setUser(res.user)
      lastActivityRef.current = Date.now()
      setIdleWarningSec(null)
      if (!canAccessSection(res.user.role, section)) {
        setSection('dashboard')
      }
      notifySuccess(
        lang === 'sw'
          ? `Umebadilisha akaunti kwenda ${res.user.full_name}.`
          : `Switched active workspace to ${res.user.full_name}.`,
        {
          title: lang === 'sw' ? 'Akaunti Imebadilishwa' : 'Role Switched',
          refCode: res.user.role.replace(/_/g, ' ').toUpperCase(),
        }
      )
      api
        .me()
        .then((m) => setAuthority(m.authority))
        .catch(() => setAuthority(null))
    } catch (err) {
      notifyError(err, {
        title: lang === 'sw' ? 'Imeshindwa Kubadili Akaunti' : 'Could Not Switch Role',
      })
    }
  }

  const handleLogout = () => {
    api.logout().catch(() => {})
    forceLocalLogout()
    notifySuccess(
      lang === 'sw'
        ? 'Umetoka kwenye mfumo kwa usalama.'
        : 'You have been signed out safely.',
      { title: lang === 'sw' ? 'Umetoka Salama' : 'Signed Out' }
    )
  }

  const navigate = (next: NavSection) => {
    setSection(next)
    setMobileOpen(false)
  }

  const usersLabel =
    user?.role === 'posta_admin'
      ? t(lang, 'users_posta')
      : rbac.isSuperAdmin(user?.role || '')
      ? t(lang, 'users_all')
      : t(lang, 'users_lowe')

  const sectionTitles: Record<NavSection, string> = {
    dashboard: lang === 'sw' ? 'Muhtasari' : 'Overview',
    shipments: lang === 'sw' ? 'Mizigo ya POSTA' : 'POSTA Shipments',
    handover_desk: lang === 'sw' ? 'Kaunta ya Makabidhiano' : 'Pickup & Handover Desk',
    quote_calc: lang === 'sw' ? 'Kikokotoo cha Bima' : 'Quote Calculator',
    underwriting: t(lang, 'tab_underwriting'),
    payments: t(lang, 'tab_payments'),
    policies: lang === 'sw' ? 'Vyeti & Sera za Bima' : 'Policies & Certificates',
    settlement: lang === 'sw' ? 'Kamisheni & Settlement' : 'Commission & Settlement',
    claims: t(lang, 'tab_claims'),
    evidence: lang === 'sw' ? 'Ushahidi & Uharibifu' : 'Disputed & Photo Evidence',
    analytics: lang === 'sw' ? 'Takwimu za Matawi' : 'Branch Analytics',
    sms_log: lang === 'sw' ? 'SMS za Wateja' : 'Customer SMS Log',
    admin: t(lang, 'tab_admin'),
    users: usersLabel,
    integrations: lang === 'sw' ? 'Integrations & SMS' : 'Integrations & SMS',
    audit: t(lang, 'tab_audit'),
    track: lang === 'sw' ? 'Fuatilia Mzigo' : 'Track Parcel',
    verify: t(lang, 'verify_portal'),
    account: t(lang, 'account_settings'),
  }

  // Public mobile-first Customer Handover Inspection view (works with or without login)
  if (handoverToken || handoverTracking) {
    return (
      <div className="auth-page">
        <div className="auth-topbar">
          <div
            className="brand-mark"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              window.history.replaceState({}, '', '/')
              setHandoverToken('')
              setHandoverTracking('')
              if (!user) setGuestPage('landing')
            }}
          >
            <div className="brand-badge brand-logo-badge">
              <img src="/lowe-mark.png" alt="LÖWE Insurance Agency" />
            </div>
            <div className="brand-text">
              <span className="brand-wordmark">LÖWE</span>
              <span className="brand-sub">{t(lang, 'brand_sub')}</span>
            </div>
          </div>
          <div className="auth-topbar-right">
            <button
              type="button"
              className="btn btn-secondary btn-sm auth-home-btn"
              onClick={() => {
                window.history.replaceState({}, '', '/')
                setHandoverToken('')
                setHandoverTracking('')
                if (!user) setGuestPage('landing')
              }}
            >
              {lang === 'sw' ? '← Rudi Mwanzo' : '← Back to Home'}
            </button>
            <div className="lang-toggle">
              <button className={lang === 'en' ? 'active' : ''} onClick={() => changeLang('en')}>
                EN
              </button>
              <button className={lang === 'sw' ? 'active' : ''} onClick={() => changeLang('sw')}>
                SW
              </button>
            </div>
          </div>
        </div>
        <Suspense fallback={<PageLoader lang={lang} />}>
          <CustomerHandoverPage
            lang={lang}
            token={handoverToken}
            trackingId={handoverTracking || undefined}
            onBack={
              user
                ? () => {
                    window.history.replaceState({}, '', '/')
                    setHandoverToken('')
                    setHandoverTracking('')
                  }
                : undefined
            }
          />
        </Suspense>
      </div>
    )
  }

  if (publicTrackMode) {
    return (
      <div className="auth-page">
        <div className="auth-topbar">
          <div
            className="brand-mark"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              window.history.replaceState({}, '', '/')
              setPublicTrackMode(false)
              setPublicTrackParam('')
              setGuestPage('landing')
            }}
          >
            <div className="brand-badge brand-logo-badge">
              <img src="/lowe-mark.png" alt="LÖWE Insurance Agency" />
            </div>
            <div className="brand-text">
              <span className="brand-wordmark">LÖWE</span>
              <span className="brand-sub">{t(lang, 'brand_sub')}</span>
            </div>
          </div>
          <div className="auth-topbar-right">
            <button
              type="button"
              className="btn btn-secondary btn-sm auth-home-btn"
              onClick={() => {
                window.history.replaceState({}, '', '/')
                setPublicTrackMode(false)
                setPublicTrackParam('')
                setGuestPage('landing')
              }}
            >
              {lang === 'sw' ? '← Rudi Mwanzo' : '← Back to Home'}
            </button>
            <div className="lang-toggle">
              <button className={lang === 'en' ? 'active' : ''} onClick={() => changeLang('en')}>
                EN
              </button>
              <button className={lang === 'sw' ? 'active' : ''} onClick={() => changeLang('sw')}>
                SW
              </button>
            </div>
          </div>
        </div>
        <Suspense fallback={<PageLoader lang={lang} />}>
          <PublicTrackPage
            lang={lang}
            initialTrackingId={publicTrackParam}
            onOpenVerify={() => {
              setPublicTrackMode(false)
              setPublicTrackParam('')
              openGuestPage('verify', '/verify')
            }}
            onBack={() => {
              window.history.replaceState({}, '', '/')
              setPublicTrackMode(false)
              setPublicTrackParam('')
              if (!user) setGuestPage('landing')
            }}
          />
        </Suspense>
      </div>
    )
  }

  // Unauthenticated views: Landing Page #2 (default), Login, or Public Verify
  if (!booting && !user) {
    if (guestPage === 'landing') {
      return (
        <Suspense fallback={<PageLoader lang={lang} />}>
          <LandingPage
            lang={lang}
            onChangeLang={changeLang}
            onOpenLogin={() => openGuestPage('login', '/login')}
            onOpenEService={() => {
              setEserviceToken('')
              openGuestPage('eservice', '/e-service')
            }}
            onOpenTerms={() => openGuestPage('terms', '/terms')}
            onOpenPrivacy={() => openGuestPage('privacy', '/privacy')}
            onTrackSubmit={(trk) => {
              window.history.replaceState({}, '', `/track/${encodeURIComponent(trk)}`)
              setPublicTrackParam(trk)
              setPublicTrackMode(true)
            }}
            onVerifySubmit={(pol) => {
              setVerifyPolicyParam(pol)
              openGuestPage('verify', '/verify')
            }}
          />
        </Suspense>
      )
    }

    return (
      <div className="auth-page">
        <div className="auth-topbar">
          <div
            className="brand-mark"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              window.history.replaceState({}, '', '/')
              setVerifyPolicyParam('')
              setGuestPage('landing')
            }}
          >
            <div className="brand-badge brand-logo-badge">
              <img src="/lowe-mark.png" alt="LÖWE Insurance Agency" />
            </div>
            <div className="brand-text">
              <span className="brand-wordmark">LÖWE</span>
              <span className="brand-sub">{t(lang, 'brand_sub')}</span>
            </div>
          </div>
          <div className="auth-topbar-right">
            <button
              type="button"
              className="btn btn-secondary btn-sm auth-home-btn"
              onClick={() => {
                window.history.replaceState({}, '', '/')
                setVerifyPolicyParam('')
                setGuestPage('landing')
              }}
            >
              {lang === 'sw' ? '← Rudi Mwanzo' : '← Back to Home'}
            </button>
            <div className="lang-toggle">
              <button className={lang === 'en' ? 'active' : ''} onClick={() => changeLang('en')}>
                EN
              </button>
              <button className={lang === 'sw' ? 'active' : ''} onClick={() => changeLang('sw')}>
                SW
              </button>
            </div>
          </div>
        </div>

        <Suspense fallback={<PageLoader lang={lang} />}>
          {guestPage === 'verify' ? (
            <VerifyPolicyPage
              lang={lang}
              initialPolicyNo={verifyPolicyParam}
              onBack={() => {
                window.history.replaceState({}, '', '/')
                setVerifyPolicyParam('')
                setGuestPage('landing')
              }}
            />
          ) : guestPage === 'eservice' ? (
            <EServicePage
              lang={lang}
              initialToken={eserviceToken}
              onBack={() => {
                window.history.replaceState({}, '', '/')
                setEserviceToken('')
                setGuestPage('landing')
              }}
            />
          ) : guestPage === 'terms' ? (
            <TermsPage
              lang={lang}
              onBack={() => openGuestPage('landing', '/')}
              onOpenPrivacy={() => openGuestPage('privacy', '/privacy')}
            />
          ) : guestPage === 'privacy' ? (
            <PrivacyPolicyPage
              lang={lang}
              onBack={() => openGuestPage('landing', '/')}
              onOpenTerms={() => openGuestPage('terms', '/terms')}
            />
          ) : (
            <LoginPage
              lang={lang}
              sessionNotice={sessionNotice}
              onAuthenticated={handleAuth}
              onOpenVerify={() => openGuestPage('verify', '/verify')}
              onOpenTrack={() => {
                window.history.replaceState({}, '', '/track')
                setPublicTrackParam('')
                setPublicTrackMode(true)
              }}
              onBackHome={() => openGuestPage('landing', '/')}
            />
          )}
        </Suspense>

        <footer className="app-subtle-footer">
          <span>&copy; {Math.max(2027, new Date().getFullYear())} LÖWE Insurance Agency</span>
          <span className="legal-inline-footer-links">
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault()
                openGuestPage('terms', '/terms')
              }}
            >
              {lang === 'sw' ? 'Vigezo na Masharti' : 'Terms & Conditions'}
            </a>
            <span>·</span>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault()
                openGuestPage('privacy', '/privacy')
              }}
            >
              {lang === 'sw' ? 'Sera ya Faragha' : 'Privacy Policy'}
            </a>
            <span>·</span>
            <span>
              Powered by{' '}
              <a
                href="https://wa.me/255779304500"
                target="_blank"
                rel="noopener noreferrer"
                title="Contact CREST"
              >
                <strong>CREST</strong>
              </a>
            </span>
          </span>
        </footer>
      </div>
    )
  }

  if (booting) {
    return (
      <div className="page-body">
        <div className="card">Loading LÖWE...</div>
      </div>
    )
  }

  const initials = (user?.full_name || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  const allow = (s: NavSection) => canAccessSection(user?.role, s)
  const hasPostaGroup = allow('shipments') || allow('handover_desk') || allow('quote_calc')
  const hasLoweOpsGroup =
    allow('underwriting') ||
    allow('payments') ||
    allow('policies') ||
    allow('settlement') ||
    allow('claims') ||
    allow('evidence')
  const hasGovGroup =
    allow('analytics') ||
    allow('sms_log') ||
    allow('admin') ||
    allow('users') ||
    allow('integrations') ||
    allow('audit') ||
    allow('track') ||
    allow('verify') ||
    allow('account')

  return (
    <div className={`layout ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <div
        className={`sidebar-overlay ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      {/* Collapsible Left Sidebar */}
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <div className="brand-badge brand-logo-badge">
              <img src="/lowe-mark.png" alt="LÖWE Insurance Agency" />
            </div>
            {!collapsed && (
              <div className="brand-text">
                <span className="brand-wordmark">LÖWE</span>
                <span className="brand-sub">INSURANCE AGENCY</span>
              </div>
            )}
          </div>
          <button
            className="sidebar-collapse-btn"
            onClick={() => setCollapsed(!collapsed)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
          </button>
        </div>

        <nav className="sidebar-nav">
          <button
            className={`nav-item ${section === 'dashboard' ? 'active' : ''}`}
            onClick={() => navigate('dashboard')}
            title={sectionTitles.dashboard}
          >
            <HomeIcon />
            <span className="nav-label">{sectionTitles.dashboard}</span>
          </button>

          {hasPostaGroup && (
            <>
              <div className="nav-group-label">
                {user?.portal === 'lowe' ? 'Counter & Quotes' : 'POSTA Counter'}
              </div>
              {allow('shipments') && (
                <button
                  className={`nav-item ${section === 'shipments' ? 'active' : ''}`}
                  onClick={() => navigate('shipments')}
                  title={sectionTitles.shipments}
                >
                  <PackageIcon />
                  <span className="nav-label">{sectionTitles.shipments}</span>
                </button>
              )}
              {allow('handover_desk') && (
                <button
                  className={`nav-item ${section === 'handover_desk' ? 'active' : ''}`}
                  onClick={() => navigate('handover_desk')}
                  title={sectionTitles.handover_desk}
                >
                  <QrCodeIcon />
                  <span className="nav-label">{sectionTitles.handover_desk}</span>
                </button>
              )}
              {allow('quote_calc') && (
                <button
                  className={`nav-item ${section === 'quote_calc' ? 'active' : ''}`}
                  onClick={() => navigate('quote_calc')}
                  title={sectionTitles.quote_calc}
                >
                  <CalculatorIcon />
                  <span className="nav-label">{sectionTitles.quote_calc}</span>
                </button>
              )}
            </>
          )}

          {hasLoweOpsGroup && (
            <>
              <div className="nav-group-label">
                {user?.portal === 'posta' ? 'Policies & Claims' : 'Insurance Operations'}
              </div>
              {allow('underwriting') && (
                <button
                  className={`nav-item ${section === 'underwriting' ? 'active' : ''}`}
                  onClick={() => navigate('underwriting')}
                  title={sectionTitles.underwriting}
                >
                  <CheckCircleIcon />
                  <span className="nav-label">{sectionTitles.underwriting}</span>
                </button>
              )}
              {allow('payments') && (
                <button
                  className={`nav-item ${section === 'payments' ? 'active' : ''}`}
                  onClick={() => navigate('payments')}
                  title={sectionTitles.payments}
                >
                  <CreditCardIcon />
                  <span className="nav-label">{sectionTitles.payments}</span>
                </button>
              )}
              {allow('policies') && (
                <button
                  className={`nav-item ${section === 'policies' ? 'active' : ''}`}
                  onClick={() => navigate('policies')}
                  title={sectionTitles.policies}
                >
                  <AwardIcon />
                  <span className="nav-label">{sectionTitles.policies}</span>
                </button>
              )}
              {allow('settlement') && (
                <button
                  className={`nav-item ${section === 'settlement' ? 'active' : ''}`}
                  onClick={() => navigate('settlement')}
                  title={sectionTitles.settlement}
                >
                  <ScaleIcon />
                  <span className="nav-label">{sectionTitles.settlement}</span>
                </button>
              )}
              {allow('claims') && (
                <button
                  className={`nav-item ${section === 'claims' ? 'active' : ''}`}
                  onClick={() => navigate('claims')}
                  title={sectionTitles.claims}
                >
                  <AlertCircleIcon />
                  <span className="nav-label">{sectionTitles.claims}</span>
                </button>
              )}
              {allow('evidence') && (
                <button
                  className={`nav-item ${section === 'evidence' ? 'active' : ''}`}
                  onClick={() => navigate('evidence')}
                  title={sectionTitles.evidence}
                >
                  <CameraIcon size={17} />
                  <span className="nav-label">{sectionTitles.evidence}</span>
                </button>
              )}
            </>
          )}

          {hasGovGroup && (
            <>
              <div className="nav-group-label">
                {user?.portal === 'posta' ? 'Insights & Tools' : 'Insights & Governance'}
              </div>
              {allow('analytics') && (
                <button
                  className={`nav-item ${section === 'analytics' ? 'active' : ''}`}
                  onClick={() => navigate('analytics')}
                  title={sectionTitles.analytics}
                >
                  <BarChartIcon />
                  <span className="nav-label">{sectionTitles.analytics}</span>
                </button>
              )}
              {allow('sms_log') && (
                <button
                  className={`nav-item ${section === 'sms_log' ? 'active' : ''}`}
                  onClick={() => navigate('sms_log')}
                  title={sectionTitles.sms_log}
                >
                  <MessageIcon />
                  <span className="nav-label">{sectionTitles.sms_log}</span>
                </button>
              )}
              {allow('admin') && (
                <button
                  className={`nav-item ${section === 'admin' ? 'active' : ''}`}
                  onClick={() => navigate('admin')}
                  title={sectionTitles.admin}
                >
                  <SlidersIcon />
                  <span className="nav-label">{sectionTitles.admin}</span>
                </button>
              )}
              {allow('users') && (
                <button
                  className={`nav-item ${section === 'users' ? 'active' : ''}`}
                  onClick={() => navigate('users')}
                  title={sectionTitles.users}
                >
                  <UsersIcon />
                  <span className="nav-label">{sectionTitles.users}</span>
                </button>
              )}
              {allow('integrations') && (
                <button
                  className={`nav-item ${section === 'integrations' ? 'active' : ''}`}
                  onClick={() => navigate('integrations')}
                  title={sectionTitles.integrations}
                >
                  <SlidersIcon />
                  <span className="nav-label">{sectionTitles.integrations}</span>
                </button>
              )}
              {allow('audit') && (
                <button
                  className={`nav-item ${section === 'audit' ? 'active' : ''}`}
                  onClick={() => navigate('audit')}
                  title={sectionTitles.audit}
                >
                  <DocumentIcon />
                  <span className="nav-label">{sectionTitles.audit}</span>
                </button>
              )}
              {allow('track') && (
                <button
                  className={`nav-item ${section === 'track' ? 'active' : ''}`}
                  onClick={() => navigate('track')}
                  title={sectionTitles.track}
                >
                  <PackageIcon />
                  <span className="nav-label">{sectionTitles.track}</span>
                </button>
              )}
              {allow('verify') && (
                <button
                  className={`nav-item ${section === 'verify' ? 'active' : ''}`}
                  onClick={() => navigate('verify')}
                  title={sectionTitles.verify}
                >
                  <ShieldIcon />
                  <span className="nav-label">{sectionTitles.verify}</span>
                </button>
              )}
              {allow('account') && (
                <button
                  className={`nav-item ${section === 'account' ? 'active' : ''}`}
                  onClick={() => navigate('account')}
                  title={sectionTitles.account}
                >
                  <UserIcon />
                  <span className="nav-label">{sectionTitles.account}</span>
                </button>
              )}
            </>
          )}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle menu"
            >
              <MenuIcon />
            </button>
            <span className="topbar-title">{sectionTitles[section]}</span>
          </div>

          <div className="topbar-right">
            {demoMode && personas.length > 0 && (
              <select
                className="role-select"
                value={user?.username || ''}
                onChange={(e) => handleDemoSwitch(e.target.value)}
                aria-label="Switch demo role"
                title="Switch role (Pitch Mode)"
              >
                {personas.map((p) => (
                  <option key={p.username} value={p.username}>
                    Role: {p.role.replace('_', ' ')}
                  </option>
                ))}
              </select>
            )}

            <div className="lang-toggle" role="group" aria-label="Language">
              <button className={lang === 'en' ? 'active' : ''} onClick={() => changeLang('en')}>
                EN
              </button>
              <button className={lang === 'sw' ? 'active' : ''} onClick={() => changeLang('sw')}>
                SW
              </button>
            </div>

            <button
              type="button"
              className={`topbar-profile ${section === 'account' ? 'active' : ''}`}
              onClick={() => navigate('account')}
              title={sectionTitles.account}
            >
              <div className="user-avatar">
                {user?.avatar_url ? (
                  <img src={user.avatar_url} alt={user.full_name} />
                ) : (
                  initials
                )}
              </div>
              <div className="topbar-profile-meta">
                <div className="topbar-profile-name">{user?.full_name.split('(')[0].trim()}</div>
                <div className="topbar-profile-role">{user?.role.replace('_', ' ')}</div>
              </div>
            </button>

            <button
              type="button"
              className="topbar-signout"
              onClick={handleLogout}
              title={t(lang, 'sign_out')}
            >
              <LogOutIcon size={15} />
              <span className="topbar-signout-label">{t(lang, 'sign_out')}</span>
            </button>
          </div>
        </header>

        <main className="page-body">
          <Suspense fallback={<PageLoader lang={lang} />}>
            {section === 'dashboard' && user && (
              <DashboardView
                lang={lang}
                userName={user.full_name}
                userRole={user.role}
                userBranch={user.branch_name}
                onNavigate={navigate}
              />
            )}
            {section === 'shipments' && (
              <PostaPortal
                lang={lang}
                userBranch={user?.branch_name}
                onOpenCustomerHandover={(tok) => setHandoverToken(tok)}
              />
            )}
            {(section === 'handover_desk' ||
              section === 'quote_calc' ||
              section === 'policies' ||
              section === 'settlement' ||
              section === 'evidence' ||
              section === 'analytics' ||
              section === 'sms_log') &&
              user && (
                <RoleWorkspacesPage
                  lang={lang}
                  section={section as WorkspaceSection}
                  user={user}
                  onNavigate={navigate}
                  onOpenCustomerHandover={(tok) => setHandoverToken(tok)}
                />
              )}
            {(section === 'underwriting' ||
              section === 'payments' ||
              section === 'claims' ||
              section === 'admin' ||
              section === 'audit') &&
              user && (
                <LowePortal lang={lang} section={section} user={user} authority={authority} />
              )}
            {section === 'users' && user && <UserManagementPage lang={lang} currentUser={user} />}
            {section === 'integrations' && <IntegrationsPage lang={lang} />}
            {section === 'track' && (
              <PublicTrackPage lang={lang} onOpenVerify={() => navigate('verify')} />
            )}
            {section === 'verify' && <VerifyPolicyPage lang={lang} initialPolicyNo={verifyPolicyParam} />}
            {section === 'account' && user && (
              <AccountSettingsPage
                lang={lang}
                user={user}
                onUserUpdated={(updated) => setUser(updated)}
                onSignedOutAll={() =>
                  forceLocalLogout(
                    lang === 'sw' ? 'Umeondolewa kwenye vifaa vyote.' : 'Signed out from all active devices.'
                  )
                }
              />
            )}
          </Suspense>
        </main>

        <footer className="app-subtle-footer">
          <span>&copy; {Math.max(2027, new Date().getFullYear())} LÖWE Insurance Agency · POSTA Integration</span>
          <span className="legal-inline-footer-links">
            <a href="/terms" target="_blank" rel="noopener noreferrer">
              {lang === 'sw' ? 'Vigezo na Masharti' : 'Terms & Conditions'}
            </a>
            <span>·</span>
            <a href="/privacy" target="_blank" rel="noopener noreferrer">
              {lang === 'sw' ? 'Sera ya Faragha' : 'Privacy Policy'}
            </a>
            <span>·</span>
            <span>
              Powered by{' '}
              <a
                href="https://wa.me/255779304500"
                target="_blank"
                rel="noopener noreferrer"
                title="Contact CREST"
              >
                <strong>CREST</strong>
              </a>
            </span>
          </span>
        </footer>
      </div>

      {/* 15-Minute Idle Session Warning Modal (Option 4 Floating Top Badge Style) */}
      {idleWarningSec !== null && (
        <div className="lip-notify-backdrop">
          <div className="lip-notify-wrap">
            <div className="lip-notify-card">
              <div className="lip-notify-badge warning" aria-hidden="true">
                <ShieldIcon size={23} />
              </div>
              <h3 className="lip-notify-title">
                {lang === 'sw' ? 'Session Inakaribia Kuisha' : 'Session Expiring Soon'}
              </h3>
              <p className="lip-notify-msg">
                {lang === 'sw'
                  ? `Hujatumia mfumo kwa muda. Kwa usalama, session itajifunga baada ya sekunde ${idleWarningSec}.`
                  : `You have been inactive. For security, your session will automatically end in ${idleWarningSec} second(s).`}
              </p>
              <div className="lip-notify-actions two-btn">
                <button className="btn btn-primary lip-notify-btn" onClick={handleStaySignedIn}>
                  {lang === 'sw' ? 'Endelea Kutumia' : 'Stay Signed In'}
                </button>
                <button className="btn btn-secondary lip-notify-btn" onClick={handleLogout}>
                  {t(lang, 'sign_out')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
