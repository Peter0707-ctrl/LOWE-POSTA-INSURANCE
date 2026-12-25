import React, { useEffect, useState } from 'react'
import { api, UserSummary } from '../api/client'
import { ShieldIcon } from '../components/Icons'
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
  const [showPassword, setShowPassword] = useState(false)
  const [mfaCode, setMfaCode] = useState('')
  const [showOtp, setShowOtp] = useState(false)
  const [websiteHp, setWebsiteHp] = useState('')
  const [loading, setLoading] = useState(false)
  const [demoMode, setDemoMode] = useState(false)
  const [personas, setPersonas] = useState<UserSummary[]>([])
  const [serverSiteKey, setServerSiteKey] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileReset, setTurnstileReset] = useState(0)

  const activeSiteKey = ENV_TURNSTILE_SITE_KEY || serverSiteKey
  const isSw = lang === 'sw'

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
          isSw
            ? 'Tafadhali kamilisha uthibitisho wa usalama kabla ya kuingia.'
            : 'Please complete the security verification before signing in.'
        ),
        { title: isSw ? 'Uthibitisho Unahitajika' : 'Verification Required' }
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
        title: isSw ? 'Kuingia Kumeshindikana' : 'Unable to Sign In',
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
        title: isSw ? 'Imeshindwa Kuingia Demo' : 'Demo Sign-In Unavailable',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-shell auth-shell-atelier">
      <div className="auth-atelier">
        {/* Left Architectural Intro Column */}
        <div className="auth-atelier-intro">
          <span className="auth-atelier-kicker">
            {isSw ? 'Ukurasa wa Wafanyakazi' : 'LÖWE Workspace'}
          </span>
          <h2 className="auth-atelier-title">
            {isSw ? 'Ingia kuendelea' : 'Sign in to continue'}
          </h2>
          <p className="auth-atelier-sub">
            {isSw
              ? 'Simamia bima za vifurushi, vyeti vya kidijitali, uhakiki wa makabidhiano na madai.'
              : 'Access parcel underwriting, digital certificates, handover verification, and claims operations.'}
          </p>
          <div className="auth-atelier-pills">
            <button type="button" className="atelier-pill-btn" onClick={onOpenVerify}>
              <ShieldIcon size={14} /> {t(lang, 'verify_portal')}
            </button>
            <button type="button" className="atelier-pill-btn" onClick={onOpenTrack}>
              {isSw ? 'Fuatilia Mzigo' : 'Track Parcel'}
            </button>
          </div>
        </div>

        {/* Right Borderless Underline Form Column */}
        <div className="auth-atelier-form">
          {sessionNotice && (
            <div className="notice-warn" style={{ marginBottom: 18 }}>
              {sessionNotice}
            </div>
          )}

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

            <div className="atelier-field">
              <label htmlFor="login-username" className="atelier-label">
                {t(lang, 'username')}
              </label>
              <input
                id="login-username"
                name="username"
                type="text"
                className="atelier-input"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="name@loweinsurance.co.tz"
                required
              />
            </div>

            <div className="atelier-field">
              <label htmlFor="login-password" className="atelier-label">
                {t(lang, 'password')}
              </label>
              <div className="atelier-pw-wrap">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  className="atelier-input"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  className="atelier-pw-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (isSw ? 'Ficha' : 'Hide') : (isSw ? 'Onyesha' : 'Show')}
                </button>
              </div>
            </div>

            <div className="atelier-otp-row">
              <button
                type="button"
                className="atelier-otp-toggle"
                onClick={() => setShowOtp((prev) => !prev)}
              >
                {showOtp || mfaCode
                  ? isSw
                    ? '− Ficha msimbo wa uthibitisho'
                    : '− Hide verification code'
                  : isSw
                  ? '+ Weka msimbo wa uthibitisho (tarakimu 6)'
                  : '+ Add 6-digit verification code'}
              </button>
              {(showOtp || mfaCode) && (
                <div className="atelier-otp-box">
                  <input
                    id="login-mfa"
                    name="mfa_code"
                    type="text"
                    className="atelier-input"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder={isSw ? 'Msimbo wa tarakimu 6' : '6-digit code'}
                  />
                </div>
              )}
            </div>

            {activeSiteKey && (
              <div className="atelier-turnstile-wrap">
                <TurnstileWidget
                  siteKey={activeSiteKey}
                  action="login"
                  resetTrigger={turnstileReset}
                  onToken={setTurnstileToken}
                />
              </div>
            )}

            <div className="atelier-cta-row">
              <button
                className="atelier-submit-btn"
                type="submit"
                disabled={loading || (Boolean(activeSiteKey) && !turnstileToken)}
              >
                {loading ? '...' : `${t(lang, 'sign_in')} →`}
              </button>
              {onBackHome && (
                <button type="button" className="atelier-back-link" onClick={onBackHome}>
                  {isSw ? '← Rudi Mwanzo' : '← Back to Home'}
                </button>
              )}
            </div>

            <p className="atelier-legal">
              {isSw ? 'Kwa kuingia, unakubaliana na ' : 'By signing in, you agree to our '}
              <a href="/terms" target="_blank" rel="noopener noreferrer" className="inline-link-btn">
                {isSw ? 'Vigezo na Masharti' : 'Terms & Conditions'}
              </a>
              {isSw ? ' na ' : ' and '}
              <a href="/privacy" target="_blank" rel="noopener noreferrer" className="inline-link-btn">
                {isSw ? 'Sera ya Faragha' : 'Privacy Policy'}
              </a>
              .
            </p>
          </form>
        </div>
      </div>

      {demoMode && (
        <div className="card atelier-demo-card">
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
            {isSw
              ? 'LÖWE Insurance Agency × Shirika la Posta Tanzania (POSTA)'
              : 'LÖWE Insurance Agency × Tanzania Posts Corporation (POSTA)'}
          </div>
        </div>
      )}
    </div>
  )
}
