import React, { useEffect, useState } from 'react'
import { api, UserSummary } from '../api/client'
import { CameraIcon, LockIcon, ShieldIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { ALL_POSTA_BRANCHES } from '../data/postaBranches'
import { Lang, t } from '../i18n/translations'

interface Props {
  lang: Lang
  user: UserSummary
  onUserUpdated: (updated: UserSummary) => void
  onSignedOutAll?: () => void
}

export const AccountSettingsPage: React.FC<Props> = ({ lang, user, onUserUpdated, onSignedOutAll }) => {
  const { notifySuccess, notifyError, notifyInfo, confirmAction } = useNotify()
  const [fullName, setFullName] = useState(user.full_name)
  const [email, setEmail] = useState(user.email)
  const [branchName, setBranchName] = useState(user.branch_name || '')
  const [savingProfile, setSavingProfile] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPw, setSavingPw] = useState(false)

  const [avatarBusy, setAvatarBusy] = useState(false)

  const [mfaSecret, setMfaSecret] = useState<string | null>(null)
  const [mfaCode, setMfaCode] = useState('')
  const [sessions, setSessions] = useState<
    { session_id: string; is_current: boolean; ip_address: string; user_agent: string; last_activity_at: string }[]
  >([])
  const [idleLimit, setIdleLimit] = useState(15)

  useEffect(() => {
    api
      .listSessions()
      .then((res) => {
        setSessions(res.sessions)
        setIdleLimit(res.idle_timeout_minutes)
      })
      .catch(() => {})
  }, [])

  const handleLogoutAll = async () => {
    const ok = await confirmAction({
      title: lang === 'sw' ? 'Toka Kwenye Vifaa Vyote?' : 'Sign Out All Devices?',
      message:
        lang === 'sw'
          ? 'Vikao vyote vilivyo wazi kwenye simu na kompyuta nyingine vitafungwa mara moja.'
          : 'Every active session on your phones and computers will be ended immediately.',
      confirmLabel: lang === 'sw' ? 'Ndiyo, Funga Vyote' : 'Sign Out All',
    })
    if (!ok) return
    try {
      await api.logoutAll()
      if (onSignedOutAll) onSignedOutAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kufunga Vikao' : 'Could Not Sign Out Devices' })
    }
  }

  const initials = (user.full_name || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

  const handleAvatarChange = async (file: File | null) => {
    if (!file) return
    setAvatarBusy(true)
    try {
      const updated = await api.uploadAvatar(file)
      onUserUpdated(updated)
      notifySuccess(
        lang === 'sw' ? 'Picha yako ya wasifu imehifadhiwa kikamilifu.' : 'Your profile picture has been updated.',
        { title: lang === 'sw' ? 'Picha Imehifadhiwa' : 'Profile Photo Updated' }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakia Picha' : 'Photo Upload Failed' })
    } finally {
      setAvatarBusy(false)
    }
  }

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true)
    try {
      const updated = await api.removeAvatar()
      onUserUpdated(updated)
      notifySuccess(
        lang === 'sw' ? 'Picha ya wasifu imeondolewa.' : 'Your profile picture has been removed.',
        { title: lang === 'sw' ? 'Picha Imeondolewa' : 'Profile Photo Removed' }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kuondoa Picha' : 'Could Not Remove Photo' })
    } finally {
      setAvatarBusy(false)
    }
  }

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const updated = await api.updateProfile({
        full_name: fullName,
        email,
        branch_name: branchName || null,
      })
      onUserUpdated(updated)
      notifySuccess(
        lang === 'sw' ? 'Taarifa zako za akaunti zimehifadhiwa.' : 'Your profile details have been saved.',
        { title: lang === 'sw' ? 'Wasifu Umehifadhiwa' : 'Profile Updated' }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kuhifadhi Wasifu' : 'Profile Update Failed' })
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 8) {
      notifyError(
        lang === 'sw' ? 'Nenosiri jipya liwe na angalau herufi 8.' : 'New password must be at least 8 characters.',
        { title: lang === 'sw' ? 'Nenosiri Dhaifu' : 'Password Too Short' }
      )
      return
    }
    if (newPassword !== confirmPassword) {
      notifyError(
        lang === 'sw' ? 'Nenosiri jipya halifanani na uthibitisho.' : 'New password and confirmation do not match.',
        { title: lang === 'sw' ? 'Nenosiri Halifanani' : 'Password Mismatch' }
      )
      return
    }
    setSavingPw(true)
    try {
      await api.changePassword(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      notifySuccess(
        lang === 'sw' ? 'Nenosiri lako limebadilishwa kwa usalama.' : 'Your password has been updated securely.',
        { title: lang === 'sw' ? 'Nenosiri Limebadilishwa' : 'Password Changed' }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kubadili Nenosiri' : 'Password Update Failed' })
    } finally {
      setSavingPw(false)
    }
  }

  const handleMfaSetup = async () => {
    try {
      const res = await api.setupMfa()
      setMfaSecret(res.secret)
      notifyInfo(
        lang === 'sw'
          ? 'Ongeza ufunguo wa MFA kwenye Google Authenticator au Authy kisha weka namba ya tarakimu 6 kuthibitisha.'
          : 'Add the setup key in Google Authenticator or Authy, then enter the 6-digit code to activate MFA.',
        { title: lang === 'sw' ? 'Ufunguo wa MFA Uko Tayari' : 'Authenticator Key Ready', refCode: res.secret }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kuandaa MFA' : 'MFA Setup Failed' })
    }
  }

  const handleMfaEnable = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api.enableMfa(mfaCode)
      onUserUpdated({ ...user, mfa_enabled: true })
      setMfaSecret(null)
      setMfaCode('')
      notifySuccess(
        lang === 'sw'
          ? 'Ulinzi wa hatua mbili (MFA) umewashwa kwenye akaunti yako.'
          : 'Two-factor authentication (MFA) is now enabled on your account.',
        { title: lang === 'sw' ? 'MFA Imewashwa' : 'MFA Enabled' }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Uthibitisho wa MFA Umeshindwa' : 'MFA Verification Failed' })
    }
  }

  return (
    <div style={{ maxWidth: 960 }}>
      {/* Profile Picture Card */}
      <div className="card section">
        <h2>{t(lang, 'profile_photo')}</h2>
        <div className="avatar-settings-row">
          <div className="avatar-large">
            {user.avatar_url ? (
              <img src={user.avatar_url} alt={user.full_name} />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--primary)', fontSize: 15 }}>{user.full_name}</div>
            <div className="muted mono" style={{ marginBottom: 10 }}>
              @{user.username} · {user.role.replace('_', ' ')}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer', marginBottom: 0 }}>
                <CameraIcon size={14} /> {avatarBusy ? '...' : t(lang, 'upload_photo')}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  style={{ display: 'none' }}
                  disabled={avatarBusy}
                  onChange={(e) => handleAvatarChange(e.target.files?.[0] || null)}
                />
              </label>
              {user.avatar_url && (
                <button
                  className="btn btn-outline btn-sm"
                  type="button"
                  disabled={avatarBusy}
                  onClick={handleRemoveAvatar}
                >
                  {t(lang, 'remove_photo')}
                </button>
              )}
            </div>
            <div className="smallprint">PNG, JPG, or WEBP · Max 5 MB</div>
          </div>
        </div>
      </div>

      <div className="two-col-equal section">
        {/* Profile Info */}
        <div className="card">
          <h2>{t(lang, 'profile_details')}</h2>
          <form onSubmit={handleProfileSave}>
            <div className="field" style={{ marginBottom: 12 }}>
              <label>{t(lang, 'full_name')}</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </div>
            <div className="field" style={{ marginBottom: 12 }}>
              <label>{t(lang, 'email')}</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="field">
              <label>{t(lang, 'branch')}</label>
              <input
                list="lipcams-profile-branches"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
              />
              <datalist id="lipcams-profile-branches">
                {ALL_POSTA_BRANCHES.map((br) => (
                  <option key={br} value={br} />
                ))}
              </datalist>
            </div>
            <div className="actions">
              <button className="btn btn-primary" type="submit" disabled={savingProfile}>
                {savingProfile ? '...' : t(lang, 'save_profile')}
              </button>
            </div>
          </form>
        </div>

        {/* Change Password */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <LockIcon size={17} />
            <h2 style={{ marginBottom: 0 }}>{t(lang, 'change_password')}</h2>
          </div>
          <form onSubmit={handlePasswordSave}>
            <div className="field" style={{ marginBottom: 12 }}>
              <label>{t(lang, 'current_password')}</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="field" style={{ marginBottom: 12 }}>
              <label>{t(lang, 'new_password')}</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>
            <div className="field">
              <label>{t(lang, 'confirm_password')}</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>
            <div className="actions">
              <button className="btn btn-secondary" type="submit" disabled={savingPw}>
                {savingPw ? '...' : t(lang, 'update_password')}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* MFA Security Card */}
      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldIcon size={17} />
            <h2>{t(lang, 'mfa_security')}</h2>
          </div>
          <span className={`pill ${user.mfa_enabled ? 'Active' : 'Pending'}`}>
            {user.mfa_enabled ? 'Enabled' : 'Not Enabled'}
          </span>
        </div>
        {!user.mfa_enabled && !mfaSecret && (
          <div>
            <p className="muted" style={{ marginTop: 0 }}>
              Recommended for underwriting, finance, and system administrator roles.
            </p>
            <button className="btn btn-secondary btn-sm" onClick={handleMfaSetup}>
              Set up Authenticator App (TOTP)
            </button>
          </div>
        )}
        {mfaSecret && (
          <form onSubmit={handleMfaEnable}>
            <div className="notice">
              Add this setup key in Google Authenticator / Authy: <strong className="mono">{mfaSecret}</strong>
            </div>
            <div style={{ display: 'flex', gap: 10, maxWidth: 360 }}>
              <input
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="Enter 6-digit code"
                required
              />
              <button className="btn btn-primary" type="submit">
                Verify
              </button>
            </div>
          </form>
        )}
      </div>
      {/* Active Sessions & 15-Min Idle Security */}
      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-header">
          <div>
            <h2>{lang === 'sw' ? 'Vikao Vilivyo Hai & Usalama wa Session' : 'Active Sessions & Idle Security'}</h2>
            <div className="muted">
              {lang === 'sw'
                ? `Session hujifunga kiotomatiki baada ya dakika ${idleLimit} bila matumizi.`
                : `Sessions automatically expire after ${idleLimit} minutes of inactivity.`}
            </div>
          </div>
          <button className="btn btn-danger-outline btn-sm" type="button" onClick={handleLogoutAll}>
            {lang === 'sw' ? 'Ondoka Vifaa Vyote' : 'Sign Out All Devices'}
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Session</th>
                <th>IP Address</th>
                <th>Device / Browser</th>
                <th>Last Activity (UTC)</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.session_id}>
                  <td className="mono">
                    {s.session_id} {s.is_current && <span className="pill Approved">Current</span>}
                  </td>
                  <td className="mono">{s.ip_address}</td>
                  <td className="muted" style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {s.user_agent}
                  </td>
                  <td className="mono">{s.last_activity_at.slice(0, 19).replace('T', ' ')}</td>
                </tr>
              ))}
              {sessions.length === 0 && (
                <tr>
                  <td colSpan={4} className="muted">
                    No active sessions found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
