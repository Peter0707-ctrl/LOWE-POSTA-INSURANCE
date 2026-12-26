import React, { useEffect, useRef, useState } from 'react'
import {
  api,
  AuditEventOut,
  ClaimOut,
  fmtTzs,
  PolicyOut,
  PortfolioAnalytics,
  ReportSummary,
  ShipmentDetail,
} from '../api/client'
import { CertificateModal } from '../components/CertificateModal'
import { CameraIcon, DocumentIcon, PlusIcon, SearchIcon, ShieldIcon } from '../components/Icons'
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
  | 'track'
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
  const [claims, setClaims] = useState<ClaimOut[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditEventOut[]>([])
  const [trackInput, setTrackInput] = useState('')
  const [trackResult, setTrackResult] = useState<ShipmentDetail | null>(null)
  const [certModal, setCertModal] = useState<{ policy: PolicyOut; shipment: ShipmentDetail } | null>(null)

  const isClaimsOfficer = userRole === 'claims_officer'
  const isAuditor = userRole === 'auditor'
  const langRef = useRef(lang)
  langRef.current = lang
  const notifyErrorRef = useRef(notifyError)
  notifyErrorRef.current = notifyError

  useEffect(() => {
    let active = true
    Promise.all([
      api.getSummary(),
      api.listShipments(),
      api.getAnalytics(),
      isClaimsOfficer ? api.listClaims().catch(() => []) : Promise.resolve<ClaimOut[]>([]),
      isAuditor ? api.listAudit().catch(() => []) : Promise.resolve<AuditEventOut[]>([]),
    ])
      .then(([sum, list, an, cl, aud]) => {
        if (!active) return
        setSummary(sum)
        setShipments(list)
        setAnalytics(an)
        setClaims(cl)
        setAuditLogs(aud)
      })
      .catch((err) => {
        if (!active) return
        // 401 is already handled globally by the session-expiry logout flow
        if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 401) {
          return
        }
        notifyErrorRef.current(err, {
          title: langRef.current === 'sw' ? 'Taarifa Hazikupatikana' : 'Could Not Load Dashboard',
        })
      })
    return () => {
      active = false
    }
  }, [isClaimsOfficer, isAuditor])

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

  // Claims Officer Overview Metrics
  const openClaims = claims.filter((c) => !['Settled', 'Rejected'].includes(c.status))
  const disputedShipments = shipments.filter((s) => s.delivery_status === 'DELIVERY_DISPUTED')
  const totalReserves = claims.reduce((sum, c) => sum + (c.reserve_tzs || 0), 0)
  const totalSettled = claims.reduce((sum, c) => sum + (c.approved_amount_tzs || 0), 0)
  const settledCount = claims.filter((c) => ['Approved', 'Settled'].includes(c.status)).length

  // Compliance Auditor Overview Metrics
  const highRiskBranches = (analytics?.branches || []).filter((b) => b.high_risk_alert)
  const totalBranchesMonitored = analytics?.branches.length || 0

  return (
    <div>
      <div className="greeting-formless section">
        <h1 className="greeting-title">
          {typedText}
          <span className={`type-caret ${isTyping ? 'typing' : ''}`} aria-hidden="true" />
        </h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="muted">
            {todayLabel} · {userRole.replace(/_/g, ' ')}
            {userBranch ? ` · ${userBranch}` : ''}
          </span>
          {isClaimsOfficer && (
            <span className="pill Referred">
              {lang === 'sw'
                ? 'Kituo cha Madai · Tathmini & Ushahidi'
                : 'Claims Assessment Desk · Write Authority'}
            </span>
          )}
          {isAuditor && (
            <span className="pill Issued">
              {lang === 'sw'
                ? 'HALI YA UKAGUZI · Kusoma & Ku-Export Pekee'
                : 'READ-ONLY AUDIT MODE · Zero Write Access'}
            </span>
          )}
        </div>
      </div>

      {/* ROLE-SPECIFIC OVERVIEW: CLAIMS OFFICER */}
      {isClaimsOfficer ? (
        <>
          <div className="kpi-grid section">
            <div className="kpi-card">
              <div className="kpi-label">{lang === 'sw' ? 'Madai Yanayoendelea' : 'Open Claims'}</div>
              <div className="kpi-num">{openClaims.length}</div>
              <div className="kpi-sub">
                {lang === 'sw' ? `Jumla ya madai: ${claims.length}` : `Total registered: ${claims.length}`}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">{lang === 'sw' ? 'Mizigo Yenye Mgogoro' : 'Disputed Deliveries'}</div>
              <div className="kpi-num">{disputedShipments.length}</div>
              <div className="kpi-sub">
                {lang === 'sw' ? 'Uhakiki wa QR / OTP Kaunta' : 'Counter QR / OTP disputes'}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">{lang === 'sw' ? 'Akiba ya Madai (TZS)' : 'Claims Reserves (TZS)'}</div>
              <div className="kpi-num">{fmtTzs(totalReserves)}</div>
              <div className="kpi-sub">{lang === 'sw' ? 'Makadirio ya hasara' : 'Financial exposure'}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">{lang === 'sw' ? 'Madai Yaliyoidhinishwa' : 'Approved / Settled (TZS)'}</div>
              <div className="kpi-num">{fmtTzs(totalSettled)}</div>
              <div className="kpi-sub">
                {lang === 'sw' ? `Yaliyokamilika: ${settledCount}` : `Approved/Settled cases: ${settledCount}`}
              </div>
            </div>
          </div>

          <div className="split-grid">
            <div className="card">
              <div className="card-header">
                <h2>{lang === 'sw' ? 'Foleni ya Madai Yanayohitaji Tathmini' : 'Active Claims Assessment Queue'}</h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-primary btn-sm" onClick={() => onNavigate('claims')}>
                    {lang === 'sw' ? 'Fungua Claims Register' : 'Open Claims Register'}
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('evidence')}>
                    <CameraIcon size={14} /> {lang === 'sw' ? 'Picha za Ushahidi' : 'Photo Evidence'}
                  </button>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Claim No</th>
                      <th>Tracking / Policy</th>
                      <th>Loss Type</th>
                      <th>Reserve (TZS)</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {claims.slice(0, 8).map((c) => (
                      <tr key={c.id}>
                        <td className="mono">
                          <strong>{c.claim_no}</strong>
                          <div className="muted">{c.incident_date}</div>
                        </td>
                        <td className="mono">
                          <strong>{c.posta_tracking_id}</strong>
                          <div className="muted">{c.policy_no || c.insurance_ref}</div>
                        </td>
                        <td>
                          {c.loss_type}
                          <div className="muted">{c.documents.length} doc(s)</div>
                        </td>
                        <td className="mono">
                          {fmtTzs(c.reserve_tzs)}
                          {c.approved_amount_tzs != null && (
                            <div className="muted">Appr: {fmtTzs(c.approved_amount_tzs)}</div>
                          )}
                        </td>
                        <td>
                          <span
                            className={`pill ${
                              c.status === 'Settled' || c.status === 'Approved'
                                ? 'Approved'
                                : c.status === 'Rejected'
                                ? 'Declined'
                                : 'Referred'
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {claims.length === 0 && (
                      <tr>
                        <td colSpan={5} className="muted">
                          {lang === 'sw'
                            ? 'Hakuna madai yaliyosajiliwa bado.'
                            : 'No claims lodged yet.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h2>{lang === 'sw' ? 'Ushahidi wa Mizigo Yenye Mgogoro' : 'Disputed Handover Watchlist'}</h2>
              </div>
              {disputedShipments.length === 0 ? (
                <p className="muted" style={{ marginTop: 0 }}>
                  {lang === 'sw'
                    ? 'Hakuna mzigo uliokataliwa kaunta ya POSTA kwa sasa.'
                    : 'No counter-disputed deliveries pending investigation right now.'}
                </p>
              ) : (
                disputedShipments.slice(0, 4).map((s) => (
                  <div key={s.id} className="kv-row" style={{ marginBottom: 6 }}>
                    <div>
                      <div className="mono" style={{ fontWeight: 600 }}>
                        {s.posta_tracking_id}
                      </div>
                      <div className="muted">
                        {s.origin} → {s.destination} · {s.media.length} photo(s)
                      </div>
                    </div>
                    <span className="pill Declined">DISPUTED</span>
                  </div>
                ))
              )}

              <hr style={{ border: 'none', borderTop: '1px solid var(--line)', margin: '14px 0' }} />

              <h3 style={{ fontSize: 14, marginBottom: 10 }}>
                {lang === 'sw' ? 'Kagua Mzigo Haraka' : 'Quick Claim / Shipment Lookup'}
              </h3>
              <form onSubmit={handleTrack}>
                <div className="field">
                  <input
                    id="dashboard-quick-track"
                    name="quick_track"
                    value={trackInput}
                    onChange={(e) => setTrackInput(e.target.value)}
                    placeholder={lang === 'sw' ? 'Tracking ID au Insurance Ref' : 'Tracking ID or Insurance Ref'}
                  />
                </div>
                <div className="actions">
                  <button className="btn btn-primary btn-sm" type="submit" style={{ flex: 1 }}>
                    <SearchIcon size={14} /> {t(lang, 'check_status')}
                  </button>
                  <button
                    className="btn btn-outline btn-sm"
                    type="button"
                    onClick={() => onNavigate('sms_log')}
                  >
                    SMS Log
                  </button>
                </div>
              </form>
              {trackResult && (
                <div style={{ marginTop: 12 }}>
                  <div className="kv-row">
                    <span className="kv-label">Reference</span>
                    <span className="kv-val mono">{trackResult.insurance_ref}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-label">Delivery</span>
                    <span className="kv-val mono">{trackResult.delivery_status}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-label">Photos</span>
                    <span className="kv-val mono">{trackResult.media.length}</span>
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
        </>
      ) : isAuditor ? (
        /* ROLE-SPECIFIC OVERVIEW: COMPLIANCE AUDITOR (STRICT READ-ONLY) */
        <>
          <div className="kpi-grid section">
            <div className="kpi-card">
              <div className="kpi-label">{lang === 'sw' ? 'Rekodi za Ukaguzi' : 'Immutable Audit Events'}</div>
              <div className="kpi-num">{auditLogs.length}</div>
              <div className="kpi-sub">UTC Timestamp + Correlation ID</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">{t(lang, 'kpi_active_policies')}</div>
              <div className="kpi-num">{summary?.active_policies_count ?? 0}</div>
              <div className="kpi-sub">Verifiable QR certificates</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">{t(lang, 'kpi_reconciled_prem')}</div>
              <div className="kpi-num">{fmtTzs(summary?.reconciled_premium_tzs ?? 0)}</div>
              <div className="kpi-sub">Quoted: TZS {fmtTzs(summary?.total_quoted_premium_tzs ?? 0)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">{lang === 'sw' ? 'Matawi Hatari (Loss Ratio)' : 'High-Risk Branches'}</div>
              <div className="kpi-num">{highRiskBranches.length}</div>
              <div className="kpi-sub">
                {lang === 'sw'
                  ? `Matawi yanayofuatiliwa: ${totalBranchesMonitored}`
                  : `Monitored branches: ${totalBranchesMonitored}`}
              </div>
            </div>
          </div>

          <div className="split-grid">
            <div className="card">
              <div className="card-header">
                <h2>{lang === 'sw' ? 'Matukio ya Hivi Karibuni ya Audit Trail' : 'Recent Immutable Audit Trail'}</h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-primary btn-sm" onClick={() => onNavigate('audit')}>
                    <DocumentIcon size={14} /> {lang === 'sw' ? 'Audit Log & CSV' : 'Full Audit & CSV'}
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('settlement')}>
                    {lang === 'sw' ? 'Settlement LÖWE/POSTA' : 'Settlement Ledger'}
                  </button>
                </div>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Timestamp (UTC)</th>
                      <th>Actor &amp; Role</th>
                      <th>Action</th>
                      <th>Object</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.slice(0, 8).map((ev) => (
                      <tr key={ev.id}>
                        <td className="mono">{ev.created_at.slice(0, 19).replace('T', ' ')}</td>
                        <td>
                          <strong>{ev.actor_username}</strong>
                          <div className="muted mono">{ev.actor_role}</div>
                        </td>
                        <td className="mono">{ev.action}</td>
                        <td className="mono">
                          {ev.object_type}: {ev.object_id}
                        </td>
                      </tr>
                    ))}
                    {auditLogs.length === 0 && (
                      <tr>
                        <td colSpan={4} className="muted">
                          No audit events recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <h2>{lang === 'sw' ? 'Muhtasari wa Uzingatiaji (Compliance)' : 'Compliance Oversight'}</h2>
              </div>
              <div className="kv-row">
                <span className="kv-label">Access Privilege</span>
                <span className="kv-val">Read-Only / Export Only</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Total Shipments Audited</span>
                <span className="kv-val mono">{summary?.shipment_count ?? shipments.length}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Declared Value Portfolio</span>
                <span className="kv-val mono">TZS {fmtTzs(summary?.total_declared_value_tzs ?? 0)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Claims Reserves Exposure</span>
                <span className="kv-val mono">TZS {fmtTzs(summary?.claims_reserve_tzs ?? 0)}</span>
              </div>
              <div className="actions" style={{ marginTop: 14 }}>
                <button
                  className="btn btn-primary btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => onNavigate('analytics')}
                >
                  {lang === 'sw' ? 'Takwimu za Matawi' : 'Branch Analytics'}
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigate('verify')}
                >
                  <ShieldIcon size={14} /> Verify Policy
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        /* STANDARD OPERATIONAL OVERVIEW (POSTA, UNDERWRITING, FINANCE, ADMINS) */
        <>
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
                    id="dashboard-quick-track"
                    name="quick_track"
                    value={trackInput}
                    onChange={(e) => setTrackInput(e.target.value)}
                    placeholder={lang === 'sw' ? 'Tracking ID au Insurance Ref' : 'Tracking ID or Insurance Ref'}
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
        </>
      )}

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
