import React, { useEffect, useState } from 'react'
import { api, UserSummary } from '../api/client'
import { LockIcon, ShieldIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { TurnstileWidget } from '../components/TurnstileWidget'
import { Lang, t } from '../i18n/translations'

interface Props {
  lang: Lang
  sessionNotice?: string | null
  onAuthenticated: (token: string, user: UserSummary, demoMode: boolean) => void
  onOpenVerify: () => void
  onOpenTrack: () => void
  onBackHome?: () => void
}

const ENV_TURNSTILE_SITE_KEY = String(import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim()

export const LoginPage: React.FC<Props> = ({
  lang,
  sessionNotice,
  onAuthenticated,
  onOpenVerify,
  onOpenTrack,
  onBackHome,
}) => {
  const { notifyError } = useNotify()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [websiteHp, setWebsiteHp] = useState('')
  const [loading, setLoading] = useState(false)
  const [demoMode, setDemoMode] = useState(false)
  const [personas, setPersonas] = useState<UserSummary[]>([])
  const [serverSiteKey, setServerSiteKey] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileReset, setTurnstileReset] = useState(0)

  const activeSiteKey = ENV_TURNSTILE_SITE_KEY || serverSiteKey

  useEffect(() => {
    api
      .demoPersonas()
      .then((res) => {
        setDemoMode(res.demo_mode)
        setPersonas(res.personas)
        if (res.turnstile_site_key) {
          setServerSiteKey(String(res.turnstile_site_key).trim())
        }
      })
      .catch(() => {})
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (activeSiteKey && !turnstileToken) {
      notifyError(
        new Error(
          lang === 'sw'
            ? 'Tafadhali kamilisha uthibitisho wa usalama kabla ya kuingia.'
            : 'Please complete the security verification before signing in.'
        ),
        { title: lang === 'sw' ? 'Uthibitisho Unahitajika' : 'Verification Required' }
      )
      return
    }
    setLoading(true)
    try {
      const res = await api.login(
        username,
        password,
        mfaCode || undefined,
        websiteHp || undefined,
        turnstileToken || undefined
      )
      onAuthenticated(res.access_token, res.user, res.demo_mode)
    } catch (err) {
      notifyError(err, {
        title: lang === 'sw' ? 'Kuingia Kumeshindikana' : 'Unable to Sign In',
      })
    } finally {
      setLoading(false)
      setTurnstileToken('')
      setTurnstileReset((n) => n + 1)
    }
  }

  const handleQuickLogin = async (uname: string) => {
    setLoading(true)
    try {
      const res = await api.demoSwitch(uname)
      onAuthenticated(res.access_token, res.user, res.demo_mode)
    } catch (err) {
      notifyError(err, {
        title: lang === 'sw' ? 'Imeshindwa Kuingia Demo' : 'Demo Sign-In Unavailable',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-shell">
      <div className={demoMode ? 'auth-grid' : 'auth-grid auth-grid-single'}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <LockIcon size={18} />
              <h2>{t(lang, 'login_title')}</h2>
            </div>
            {onBackHome && (
              <button className="btn btn-outline btn-sm" type="button" onClick={onBackHome}>
                {lang === 'sw' ? '← Mwanzo' : '← Home'}
              </button>
            )}
          </div>
          <p className="muted" style={{ marginTop: 0, marginBottom: 14 }}>
            {lang === 'sw'
              ? 'Ufikiaji wa wafanyakazi pekee — akaunti hutengenezwa na POSTA / LÖWE Admins.'
              : 'Authorized staff only — accounts are created by POSTA & LÖWE Administrators (no public sign-up).'}
          </p>

          {sessionNotice && <div className="notice-warn">{sessionNotice}</div>}

          <form onSubmit={handleSubmit}>
            {/* Invisible anti-bot honeypot */}
            <input
              type="text"
              name="website_hp"
              className="hp-field"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={websiteHp}
              onChange={(e) => setWebsiteHp(e.target.value)}
            />
            <div className="field" style={{ marginBottom: 12 }}>
              <label htmlFor="login-username">{t(lang, 'username')}</label>
              <input
                id="login-username"
                name="username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={lang === 'sw' ? 'Jina la mtumiaji au barua pepe' : 'Username or email address'}
                required
              />
            </div>
            <div className="field" style={{ marginBottom: 12 }}>
              <label htmlFor="login-password">{t(lang, 'password')}</label>
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="field" style={{ marginBottom: 12 }}>
              <label htmlFor="login-mfa">{t(lang, 'mfa_code')}</label>
              <input
                id="login-mfa"
                name="mfa_code"
                autoComplete="one-time-code"
                inputMode="numeric"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="Optional unless MFA enabled"
              />
            </div>

            {activeSiteKey && (
              <TurnstileWidget
                siteKey={activeSiteKey}
                action="login"
                resetTrigger={turnstileReset}
                onToken={setTurnstileToken}
              />
            )}

            <div className="actions">
              <button
                className="btn btn-primary"
                type="submit"
                disabled={loading || (Boolean(activeSiteKey) && !turnstileToken)}
                style={{ flex: 1 }}
              >
                {loading ? '...' : t(lang, 'sign_in')}
              </button>
              <button className="btn btn-secondary" type="button" onClick={onOpenVerify}>
                <ShieldIcon size={15} /> {t(lang, 'verify_portal')}
              </button>
              <button className="btn btn-outline" type="button" onClick={onOpenTrack}>
                {lang === 'sw' ? 'Fuatilia Mzigo' : 'Track Parcel'}
              </button>
            </div>
            <p className="smallprint" style={{ marginTop: 12, marginBottom: 0 }}>
              {lang === 'sw' ? 'Kwa kuingia, unakubaliana na ' : 'By signing in, you agree to our '}
              <a href="/terms" target="_blank" rel="noopener noreferrer" className="inline-link-btn">
                {lang === 'sw' ? 'Vigezo na Masharti' : 'Terms & Conditions'}
              </a>
              {lang === 'sw' ? ' na ' : ' and '}
              <a href="/privacy" target="_blank" rel="noopener noreferrer" className="inline-link-btn">
                {lang === 'sw' ? 'Sera ya Faragha' : 'Privacy Policy'}
              </a>
              .{' '}
              {lang === 'sw'
                ? 'Kwa usalama wako, session hufungwa kiotomatiki baada ya dakika 15 bila matumizi.'
                : 'For your protection, inactive sessions sign out automatically after 15 minutes.'}
            </p>
          </form>
        </div>

        {demoMode && (
          <div className="card">
            <h2>{t(lang, 'demo_personas_title')}</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              {t(lang, 'demo_personas_sub')}
            </p>
            <div className="persona-grid">
              {personas.map((p) => (
                <button
                  key={p.username}
                  type="button"
                  className="persona-btn"
                  disabled={loading}
                  onClick={() => handleQuickLogin(p.username)}
                >
                  <strong>{p.full_name}</strong>
                  <span className="mono">
                    {p.role} · {p.portal.toUpperCase()}
                  </span>
                </button>
              ))}
            </div>
            <div className="smallprint" style={{ marginTop: 14 }}>
              {lang === 'sw'
                ? 'LÖWE Insurance Agency × Shirika la Posta Tanzania (POSTA)'
                : 'LÖWE Insurance Agency × Tanzania Posts Corporation (POSTA)'}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
