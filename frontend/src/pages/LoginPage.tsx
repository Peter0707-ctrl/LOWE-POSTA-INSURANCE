import React, { useEffect, useState } from 'react'
import { api, UserSummary } from '../api/client'
import { LockIcon, ShieldIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { Lang, t } from '../i18n/translations'

interface Props {
  lang: Lang
  sessionNotice?: string | null
  onAuthenticated: (token: string, user: UserSummary, demoMode: boolean) => void
  onOpenVerify: () => void
  onOpenTrack: () => void
  onBackHome?: () => void
}

export const LoginPage: React.FC<Props> = ({
  lang,
  sessionNotice,
  onAuthenticated,
  onOpenVerify,
  onOpenTrack,
  onBackHome,
}) => {
  const { notifyError } = useNotify()
  const [username, setUsername] = useState('posta_officer')
  const [password, setPassword] = useState('Password123!')
  const [mfaCode, setMfaCode] = useState('')
  const [websiteHp, setWebsiteHp] = useState('')
  const [loading, setLoading] = useState(false)
  const [demoMode, setDemoMode] = useState(false)
  const [personas, setPersonas] = useState<UserSummary[]>([])

  useEffect(() => {
    api
      .demoPersonas()
      .then((res) => {
        setDemoMode(res.demo_mode)
        setPersonas(res.personas)
      })
      .catch(() => {})
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await api.login(username, password, mfaCode || undefined, websiteHp || undefined)
      onAuthenticated(res.access_token, res.user, res.demo_mode)
    } catch (err) {
      notifyError(err, {
        title: lang === 'sw' ? 'Kuingia Kumeshindikana' : 'Unable to Sign In',
      })
    } finally {
      setLoading(false)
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
      <div className="auth-grid">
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
              <label>{t(lang, 'username')}</label>
              <input value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <div className="field" style={{ marginBottom: 12 }}>
              <label>{t(lang, 'password')}</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="field" style={{ marginBottom: 14 }}>
              <label>{t(lang, 'mfa_code')}</label>
              <input
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="Optional unless MFA enabled"
              />
            </div>
            <div className="actions">
              <button className="btn btn-primary" type="submit" disabled={loading} style={{ flex: 1 }}>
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
              .
            </p>
          </form>
        </div>

        <div className="card">
          <h2>{t(lang, 'demo_personas_title')}</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            {t(lang, 'demo_personas_sub')}
          </p>

          {demoMode ? (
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
          ) : (
            <div className="notice">
              Demo quick-login is disabled in this environment. Sign in with your assigned credentials.
            </div>
          )}

          <div className="smallprint" style={{ marginTop: 14 }}>
            LÖWE Insurance Agency × Tanzania Posts Corporation (POSTA) · RBAC &amp; Delegated Underwriting Authority
            enforced server-side.
          </div>
        </div>
      </div>
    </div>
  )
}
