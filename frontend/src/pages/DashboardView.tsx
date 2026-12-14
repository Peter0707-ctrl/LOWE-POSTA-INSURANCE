import React, { useEffect, useState } from 'react'
import { api, fmtTzs, PolicyOut, PortfolioAnalytics, ReportSummary, ShipmentDetail } from '../api/client'
import { CertificateModal } from '../components/CertificateModal'
import { PlusIcon, SearchIcon, ShieldIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { canAccessSection } from '../config/rbac'
import { Lang, getTimeSalutation, t } from '../i18n/translations'

export type NavSection =
  | 'dashboard'
  | 'shipments'
  | 'handover_desk'
  | 'quote_calc'
  | 'underwriting'
  | 'payments'
  | 'policies'
  | 'settlement'
  | 'claims'
  | 'evidence'
  | 'analytics'
  | 'sms_log'
  | 'admin'
  | 'users'
  | 'integrations'
  | 'audit'
  | 'verify'
  | 'account'

interface Props {
  lang: Lang
  userName: string
  userRole: string
  userBranch?: string | null
  onNavigate: (section: NavSection) => void
}

export const DashboardView: React.FC<Props> = ({ lang, userName, userRole, userBranch, onNavigate }) => {
  const { notifySuccess, notifyError } = useNotify()
  const [summary, setSummary] = useState<ReportSummary | null>(null)
  const [analytics, setAnalytics] = useState<PortfolioAnalytics | null>(null)
  const [shipments, setShipments] = useState<ShipmentDetail[]>([])
  const [trackInput, setTrackInput] = useState('')
  const [trackResult, setTrackResult] = useState<ShipmentDetail | null>(null)
  const [certModal, setCertModal] = useState<{ policy: PolicyOut; shipment: ShipmentDetail } | null>(null)

  useEffect(() => {
    Promise.all([api.getSummary(), api.listShipments(), api.getAnalytics()])
      .then(([sum, list, an]) => {
        setSummary(sum)
        setShipments(list)
        setAnalytics(an)
      })
      .catch(() => {})
  }, [])

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault()
    setTrackResult(null)
    if (!trackInput.trim()) return
    try {
      const found = await api.getShipment(trackInput.trim())
      setTrackResult(found)
      notifySuccess(
        lang === 'sw'
          ? `Mzigo ${found.posta_tracking_id} umepatikana (${found.status}).`
          : `Shipment ${found.posta_tracking_id} found (${found.status}).`,
        {
          title: lang === 'sw' ? 'Mzigo Umepatikana' : 'Shipment Found',
          refCode: found.insurance_ref,
        }
      )
    } catch (err) {
      notifyError(err, {
        title: lang === 'sw' ? 'Mzigo Haujapatikana' : 'Shipment Not Found',
      })
    }
  }

  const awaiting = shipments.filter((s) => ['Pending', 'Referred'].includes(s.status)).length
  const salutation = getTimeSalutation(lang, userName)
  const [typedText, setTypedText] = useState('')
  const [isTyping, setIsTyping] = useState(true)

  useEffect(() => {
    setTypedText('')
    setIsTyping(true)
    let index = 0
    const timer = window.setInterval(() => {
      index += 1
      setTypedText(salutation.slice(0, index))
      if (index >= salutation.length) {
        window.clearInterval(timer)
        setIsTyping(false)
      }
    }, 48)
    return () => window.clearInterval(timer)
  }, [salutation])

  const todayLabel = new Date().toLocaleDateString(lang === 'sw' ? 'sw-TZ' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <div>
      <div className="greeting-formless section">
        <h1 className="greeting-title">
          {typedText}
          <span className={`type-caret ${isTyping ? 'typing' : ''}`} aria-hidden="true" />
        </h1>
        <div className="muted">
          {todayLabel} · {userRole.replace('_', ' ')}
          {userBranch ? ` · ${userBranch}` : ''}
        </div>
      </div>

      <div className="kpi-grid section">
        <div className="kpi-card">
          <div className="kpi-label">{t(lang, 'kpi_registered')}</div>
          <div className="kpi-num">{summary?.shipment_count ?? shipments.length}</div>
          <div className="kpi-sub">POSTA × LÖWE</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t(lang, 'kpi_awaiting')}</div>
          <div className="kpi-num">{awaiting}</div>
          <div className="kpi-sub">Underwriting queue</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t(lang, 'kpi_active_policies')}</div>
          <div className="kpi-num">{summary?.active_policies_count ?? 0}</div>
          <div className="kpi-sub">Issued certificates</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t(lang, 'kpi_reconciled_prem')}</div>
          <div className="kpi-num">{fmtTzs(summary?.reconciled_premium_tzs ?? 0)}</div>
          <div className="kpi-sub">Quoted: TZS {fmtTzs(summary?.total_quoted_premium_tzs ?? 0)}</div>
        </div>
      </div>

      {/* Minimal Flat Analytics Charts */}
      {analytics && analytics.by_product.length > 0 && (
        <div className="two-col-equal section">
          <div className="card">
            <h2>{lang === 'sw' ? 'Malipo ya Bima kwa Bidhaa' : 'Quoted Premium by Product'}</h2>
            {(() => {
              const maxPrem = Math.max(...analytics.by_product.map((p) => p.quoted_premium_tzs), 1)
              return analytics.by_product.map((p) => (
                <div key={p.product_code} className="bar-row">
                  <div className="bar-row-head">
                    <span className="mono">
                      <strong>{p.product_code}</strong> ({p.count})
                    </span>
                    <span className="mono muted">TZS {fmtTzs(p.quoted_premium_tzs)}</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill primary"
                      style={{ width: `${Math.max(6, (p.quoted_premium_tzs / maxPrem) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            })()}
          </div>

          <div className="card">
            <h2>{lang === 'sw' ? 'Hali ya Safari ya Mizigo' : 'Parcel Delivery Funnel'}</h2>
            {(() => {
              const entries = Object.entries(analytics.delivery_funnel)
              const maxCnt = Math.max(...entries.map(([, c]) => c), 1)
              return entries.map(([stage, count]) => (
                <div key={stage} className="bar-row">
                  <div className="bar-row-head">
                    <span className="mono">{stage.replace(/_/g, ' ')}</span>
                    <span className="mono">
                      <strong>{count}</strong>
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className={`bar-fill ${stage === 'DELIVERY_DISPUTED' ? 'danger' : 'secondary'}`}
                      style={{ width: count > 0 ? `${Math.max(8, (count / maxCnt) * 100)}%` : '0%' }}
                    />
                  </div>
                </div>
              ))
            })()}
          </div>
        </div>
      )}

      <div className="split-grid">
        <div className="card">
          <div className="card-header">
            <h2>Recent Shipments</h2>
            <div style={{ display: 'flex', gap: 8 }}>
              {canAccessSection(userRole, 'shipments') && (
                <button className="btn btn-primary btn-sm" onClick={() => onNavigate('shipments')}>
                  <PlusIcon size={14} /> New Shipment
                </button>
              )}
              {canAccessSection(userRole, 'underwriting') && (
                <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('underwriting')}>
                  Review Queue
                </button>
              )}
              {!canAccessSection(userRole, 'shipments') &&
                !canAccessSection(userRole, 'underwriting') &&
                canAccessSection(userRole, 'payments') && (
                  <button className="btn btn-primary btn-sm" onClick={() => onNavigate('payments')}>
                    {t(lang, 'tab_payments')}
                  </button>
                )}
              {!canAccessSection(userRole, 'shipments') &&
                !canAccessSection(userRole, 'underwriting') &&
                !canAccessSection(userRole, 'payments') &&
                canAccessSection(userRole, 'claims') && (
                  <button className="btn btn-primary btn-sm" onClick={() => onNavigate('claims')}>
                    {t(lang, 'tab_claims')}
                  </button>
                )}
              {userRole === 'auditor' && (
                <button className="btn btn-primary btn-sm" onClick={() => onNavigate('audit')}>
                  {t(lang, 'tab_audit')}
                </button>
              )}
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tracking / Ref</th>
                  <th>Route</th>
                  <th>Value (TZS)</th>
                  <th>Risk</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {shipments.slice(0, 6).map((s) => (
                  <tr key={s.id}>
                    <td className="mono">
                      <strong>{s.posta_tracking_id}</strong>
                      <div className="muted">{s.insurance_ref}</div>
                    </td>
                    <td>
                      <span className="pill">{s.product_code}</span> {s.origin} → {s.destination}
                    </td>
                    <td className="mono">{fmtTzs(s.declared_value_tzs)}</td>
                    <td>
                      <span className={`risk-badge ${s.latest_decision?.risk_class || 'B'}`}>
                        {s.latest_decision?.risk_class || 'B'}
                      </span>
                    </td>
                    <td>
                      <span className={`pill ${s.status}`}>{s.status}</span>
                    </td>
                  </tr>
                ))}
                {shipments.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      No shipments yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h2>Quick Track</h2>
          <form onSubmit={handleTrack}>
            <div className="field">
              <label>POSTA Tracking or Reference</label>
              <input
                value={trackInput}
                onChange={(e) => setTrackInput(e.target.value)}
                placeholder="e.g. TZP2026001045"
              />
            </div>
            <div className="actions">
              <button className="btn btn-primary" type="submit" style={{ flex: 1 }}>
                <SearchIcon size={14} /> {t(lang, 'check_status')}
              </button>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => onNavigate('verify')}
              >
                <ShieldIcon size={14} /> Verify
              </button>
            </div>
          </form>

          {trackResult && (
            <div style={{ marginTop: 14 }}>
              <div className="kv-row">
                <span className="kv-label">Reference</span>
                <span className="kv-val mono">{trackResult.insurance_ref}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Status</span>
                <span className={`pill ${trackResult.status}`}>{trackResult.status}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Premium</span>
                <span className="kv-val mono">
                  TZS {fmtTzs(trackResult.latest_quote?.total_premium_tzs)}
                </span>
              </div>
              {trackResult.policy && (
                <div className="actions">
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      setCertModal({ policy: trackResult.policy!, shipment: trackResult })
                    }
                  >
                    View Certificate ({trackResult.policy.policy_no})
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {certModal && (
        <CertificateModal
          policy={certModal.policy}
          shipment={certModal.shipment}
          lang={lang}
          onClose={() => setCertModal(null)}
        />
      )}
    </div>
  )
}
