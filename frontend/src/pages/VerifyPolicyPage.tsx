import React, { useEffect, useState } from 'react'
import { api, PolicyVerificationOut } from '../api/client'
import { CheckCircleIcon, SearchIcon, ShieldIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { Lang, t } from '../i18n/translations'

interface Props {
  lang: Lang
  initialPolicyNo?: string
  onBack?: () => void
}

export const VerifyPolicyPage: React.FC<Props> = ({ lang, initialPolicyNo = '', onBack }) => {
  const { notifySuccess, notifyError, notifyWarning } = useNotify()
  const [policyNo, setPolicyNo] = useState(initialPolicyNo)
  const [result, setResult] = useState<PolicyVerificationOut | null>(null)
  const [loading, setLoading] = useState(false)

  const runVerify = async (code: string) => {
    const trimmed = code.trim()
    if (!trimmed) return
    setLoading(true)
    setResult(null)
    try {
      const data = await api.verifyPolicyPublic(trimmed)
      setResult(data)
      if (data.valid) {
        notifySuccess(
          lang === 'sw'
            ? `Cheti cha bima ${data.policy_no} ni HALALI na kinaendelea kufanya kazi.`
            : `Insurance certificate ${data.policy_no} is VALID and currently active.`,
          { title: lang === 'sw' ? 'Cheti Kimethibitishwa' : 'Policy Verified', refCode: data.policy_no }
        )
      } else {
        notifyWarning(
          lang === 'sw'
            ? `Cheti ${data.policy_no} kimepatikana lakini hali yake ni ${data.status}.`
            : `Certificate ${data.policy_no} was found with status: ${data.status}.`,
          { title: lang === 'sw' ? 'Hali ya Cheti' : 'Policy Status Notice', refCode: data.policy_no }
        )
      }
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Cheti Hakijapatikana' : 'Verification Failed' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (initialPolicyNo) {
      runVerify(initialPolicyNo)
    }
  }, [initialPolicyNo])

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldIcon size={20} />
            <h2>{t(lang, 'verify_title')}</h2>
          </div>
          {onBack && (
            <button className="btn btn-outline btn-sm" onClick={onBack}>
              Back
            </button>
          )}
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          {t(lang, 'verify_desc')}
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            runVerify(policyNo)
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}
        >
          <input
            style={{ flex: 1, minWidth: 220 }}
            value={policyNo}
            onChange={(e) => setPolicyNo(e.target.value)}
            placeholder="e.g. LIP-2026-000001"
            required
          />
          <button className="btn btn-primary" type="submit" disabled={loading}>
            <SearchIcon /> {loading ? '...' : t(lang, 'verify_btn')}
          </button>
        </form>

        {result && (
          <div className="certificate-sheet" style={{ marginTop: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--primary)' }}>
                <CheckCircleIcon size={20} />
                <strong className="mono" style={{ fontSize: 16 }}>
                  {result.policy_no}
                </strong>
              </div>
              <span className={`pill ${result.status}`}>
                {result.valid ? 'VALID / ACTIVE' : result.status.toUpperCase()}
              </span>
            </div>

            <div className="kv-row">
              <span className="kv-label">Insured (Data-Minimized)</span>
              <span className="kv-val mono">{result.insured_masked}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Product / Territory</span>
              <span className="kv-val mono">
                {result.product_code} · {result.territory}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Cover Period</span>
              <span className="kv-val mono">
                {result.cover_start.slice(0, 10)} to {result.cover_end.slice(0, 10)}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Principal Insurer</span>
              <span className="kv-val">{result.insurer_name}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Wording Version</span>
              <span className="kv-val mono">{result.wording_version}</span>
            </div>
            <p className="smallprint">
              Personal contact numbers, emails, and consignee identities are withheld in accordance with Tanzanian
              data-protection minimization controls.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
