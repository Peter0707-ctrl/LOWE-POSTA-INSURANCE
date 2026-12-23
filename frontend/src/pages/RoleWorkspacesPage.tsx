import React, { useEffect, useState } from 'react'
import {
  api,
  ClaimOut,
  CoveragePlanOut,
  fmtPct,
  fmtTzs,
  HandoverSummaryOut,
  NotificationOut,
  PolicyOut,
  PortfolioAnalytics,
  SettlementReport,
  ShipmentDetail,
  UserSummary,
} from '../api/client'
import { CertificateModal } from '../components/CertificateModal'
import { HandoverQrModal } from '../components/HandoverQrModal'
import {
  CalculatorIcon,
  CameraIcon,
  CheckCircleIcon,
  DownloadIcon,
  PrintIcon,
  QrCodeIcon,
  ShieldIcon,
} from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { rbac } from '../config/rbac'
import { Lang } from '../i18n/translations'
import { NavSection } from './DashboardView'

export type WorkspaceSection =
  | 'handover_desk'
  | 'quote_calc'
  | 'policies'
  | 'settlement'
  | 'evidence'
  | 'analytics'
  | 'sms_log'

interface Props {
  lang: Lang
  section: WorkspaceSection
  user: UserSummary
  onNavigate: (next: NavSection) => void
  onOpenCustomerHandover: (token: string) => void
}

const COMMODITIES = [
  'Documents',
  'General merchandise',
  'Electronics',
  'Fragile goods',
  'Machinery / equipment',
  'High-value goods',
  'Special / Restricted',
  'Other',
]

interface QuoteEstimateResult {
  product_code: string
  plan_code: string
  base_rate: number
  loading_rate: number
  plan_rate: number
  net_premium_tzs: number
  min_premium_applied: boolean
  vat_tzs: number
  stamp_duty_tzs: number
  levy_tzs: number
  total_premium_tzs: number
  risk_class: string
  referral_flags: string[]
  excess_terms: string
}

export const RoleWorkspacesPage: React.FC<Props> = ({
  lang,
  section,
  user,
  onNavigate,
  onOpenCustomerHandover,
}) => {
  const { notifySuccess, notifyError, promptInput } = useNotify()
  const isSw = lang === 'sw'

  const [shipments, setShipments] = useState<ShipmentDetail[]>([])
  const [policies, setPolicies] = useState<PolicyOut[]>([])
  const [claims, setClaims] = useState<ClaimOut[]>([])
  const [plans, setPlans] = useState<CoveragePlanOut[]>([])
  const [settlement, setSettlement] = useState<SettlementReport | null>(null)
  const [analytics, setAnalytics] = useState<PortfolioAnalytics | null>(null)
  const [notifs, setNotifs] = useState<NotificationOut[]>([])

  // Handover desk state
  const [deskFilter, setDeskFilter] = useState<'ALL' | 'READY' | 'TRANSIT' | 'DISPUTED' | 'DONE'>('ALL')
  const [deskSearch, setDeskSearch] = useState('')
  const [qrModal, setQrModal] = useState<{
    shipmentId: number
    trackingId: string
    insuranceRef: string
    expectedReceiver: string
    handover: HandoverSummaryOut
  } | null>(null)

  // Quote Calculator state
  const [qType, setQType] = useState<'Parcel' | 'Cargo' | 'Letter'>('Parcel')
  const [qCount, setQCount] = useState('1')
  const [qTerritory, setQTerritory] = useState<'Local' | 'International'>('Local')
  const [qCommodity, setQCommodity] = useState('Electronics')
  const [qValue, setQValue] = useState('2500000')
  const [qDest, setQDest] = useState('Arusha')
  const [qResults, setQResults] = useState<Record<string, QuoteEstimateResult>>({})
  const [qLoading, setQLoading] = useState(false)

  // Policies filter & modal
  const [polSearch, setPolSearch] = useState('')
  const [polStatus, setPolStatus] = useState('')
  const [certModal, setCertModal] = useState<{ policy: PolicyOut; shipment?: ShipmentDetail | null } | null>(null)

  // Settlement state
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [reservePct, setReservePct] = useState('70')
  const [lowePct, setLowePct] = useState('20')
  const [postaPct, setPostaPct] = useState('10')

  // SMS log filter
  const [smsSearch, setSmsSearch] = useState('')
  const [smsChannel, setSmsChannel] = useState('')

  const loadSectionData = async () => {
    try {
      if (section === 'handover_desk') {
        setShipments(await api.listShipments())
      } else if (section === 'quote_calc') {
        const res = await api.listPlans()
        setPlans(res.plans)
      } else if (section === 'policies') {
        const [pList, sList] = await Promise.all([api.listPolicies(), api.listShipments()])
        setPolicies(pList)
        setShipments(sList)
      } else if (section === 'settlement') {
        const st = await api.getSettlement(fromDate || undefined, toDate || undefined)
        setSettlement(st)
        setReservePct(String(st.split_config.claims_reserve_pct))
        setLowePct(String(st.split_config.lowe_share_pct))
        setPostaPct(String(st.split_config.posta_share_pct))
      } else if (section === 'evidence') {
        const [sList, cList] = await Promise.all([api.listShipments(), api.listClaims()])
        setShipments(sList)
        setClaims(cList)
      } else if (section === 'analytics') {
        setAnalytics(await api.getAnalytics())
      } else if (section === 'sms_log') {
        setNotifs(await api.listNotifications())
      }
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kupakia Taarifa' : 'Could Not Load View' })
    }
  }

  useEffect(() => {
    loadSectionData()
  }, [section, user.username])

  // Auto-calculate all 3 plans whenever Quote Calculator inputs change
  useEffect(() => {
    if (section !== 'quote_calc') return
    const val = Number(qValue)
    if (!val || val <= 0) {
      setQResults({})
      return
    }
    setQLoading(true)
    const timer = window.setTimeout(async () => {
      try {
        const planCodes = ['STANDARD', 'COMPREHENSIVE', 'FRAGILE_SHIELD'] as const
        const responses = await Promise.all(
          planCodes.map((pc) =>
            api.estimateQuote({
              plan_code: pc,
              shipment_type: qType,
              territory: qTerritory,
              commodity: qCommodity,
              item_count: Math.max(1, Number(qCount) || 1),
              declared_value_tzs: val,
              destination: qDest || undefined,
            })
          )
        )
        const next: Record<string, QuoteEstimateResult> = {}
        planCodes.forEach((pc, idx) => {
          next[pc] = responses[idx]
        })
        setQResults(next)
      } catch (err) {
        notifyError(err, { title: isSw ? 'Hesabu Imeshindikana' : 'Quote Calculation Failed' })
      } finally {
        setQLoading(false)
      }
    }, 220)
    return () => window.clearTimeout(timer)
  }, [section, qType, qCount, qTerritory, qCommodity, qValue, qDest])

  // Actions
  const handleMarkMilestone = async (s: ShipmentDetail, statusNext: string) => {
    try {
      await api.updateTransitStatus(s.id, statusNext, s.destination)
      notifySuccess(
        isSw
          ? `Mzigo ${s.posta_tracking_id} umesasishwa kuwa ${statusNext}.`
          : `Parcel ${s.posta_tracking_id} marked as ${statusNext}.`,
        { title: isSw ? 'Hali Imesasishwa' : 'Status Updated', refCode: s.posta_tracking_id }
      )
      await loadSectionData()
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kusasisha' : 'Update Failed' })
    }
  }

  const handleMarkHandedOver = async (s: ShipmentDetail) => {
    try {
      const res = await api.markHandedOver(s.id)
      notifySuccess(
        isSw
          ? `Mzigo ${s.posta_tracking_id} umekabidhiwa! SMS yenye kiungo cha e-Service na msimbo imetumwa.`
          : `Shipment ${s.posta_tracking_id} marked as handed over! Verification & claim link SMS queued.`,
        {
          title: isSw ? 'Umekabidhiwa & SMS Imetumwa' : 'Handed Over · SMS Sent',
          refCode: `Code: ${res.otp_code}`,
        }
      )
      await loadSectionData()
    } catch (err) {
      notifyError(err, { title: isSw ? 'Hatua Haikukamilika' : 'Update Failed' })
    }
  }

  const handleOpenHandoverQr = async (s: ShipmentDetail) => {
    try {
      const ho = await api.generateHandover(s.id, 30)
      setQrModal({
        shipmentId: s.id,
        trackingId: s.posta_tracking_id,
        insuranceRef: s.insurance_ref,
        expectedReceiver: s.receiver_name,
        handover: ho,
      })
      notifySuccess(
        isSw
          ? `QR na 6-Digit OTP za mzigo ${s.posta_tracking_id} zimewashwa kwa dakika 30.`
          : `30-minute QR & 6-digit OTP activated for ${s.posta_tracking_id}.`,
        { title: isSw ? 'QR & OTP Ziko Tayari' : 'Handover Code Active', refCode: `OTP: ${ho.otp_code}` }
      )
      await loadSectionData()
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kuwasha QR/OTP' : 'Could Not Generate Code' })
    }
  }

  const handleDownloadLabel = async (s: ShipmentDetail) => {
    try {
      await api.downloadParcelLabel(s.id, s.posta_tracking_id)
      notifySuccess(
        isSw
          ? `Sticker ya mzigo ${s.posta_tracking_id} imepakuliwa.`
          : `Parcel QR sticker for ${s.posta_tracking_id} downloaded.`,
        { title: isSw ? 'Sticker Imepakuliwa' : 'Label Downloaded', refCode: s.posta_tracking_id }
      )
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kupakua Sticker' : 'Download Failed' })
    }
  }

  const handleDownloadPolicyPdf = async (policyNo: string) => {
    try {
      await api.downloadPdf(policyNo)
      notifySuccess(
        isSw ? `Cheti cha bima ${policyNo} kimepakuliwa.` : `Certificate PDF ${policyNo} downloaded.`,
        { title: isSw ? 'Cheti Kimepakuliwa' : 'Certificate Downloaded', refCode: policyNo }
      )
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kupakua PDF' : 'Download Failed' })
    }
  }

  const handleProposeCancel = async (policyNo: string) => {
    const reason = await promptInput({
      title: isSw ? 'Ombi la Kufuta Sera (Maker-Checker)' : 'Request Policy Cancellation',
      message: isSw
        ? 'Andika sababu ya kufuta cheti hiki cha bima. Ombi litatumwa kwa Checker kuidhinishwa.'
        : 'Enter the justification to cancel this policy certificate. Maker-Checker approval is required.',
      refCode: policyNo,
      placeholder: isSw ? 'Mfano: Mzigo haukusafirishwa' : 'e.g. Shipment cancelled before dispatch',
      minLength: 5,
      minLengthMessage: isSw ? 'Sababu iwe na angalau herufi 5.' : 'Please enter at least 5 characters.',
      confirmLabel: isSw ? 'Tuma Ombi' : 'Submit Request',
    })
    if (!reason) return
    try {
      const mc = await api.proposePolicyCancel(policyNo, reason)
      notifySuccess(
        isSw
          ? `Ombi la kufuta sera ${policyNo} (#${mc.id}) limetumwa kwa Checker.`
          : `Cancellation request #${mc.id} for ${policyNo} queued for Maker-Checker approval.`,
        { title: isSw ? 'Ombi Limetumwa' : 'Cancellation Queued', refCode: `MC #${mc.id}` }
      )
      await loadSectionData()
    } catch (err) {
      notifyError(err, { title: isSw ? 'Ombi Limeshindikana' : 'Cancellation Failed' })
    }
  }

  const handleFilterSettlement = async () => {
    try {
      const st = await api.getSettlement(fromDate || undefined, toDate || undefined)
      setSettlement(st)
      notifySuccess(
        isSw
          ? `Ripoti ya settlement imesasishwa (${st.summary.reconciled_count} rekodi).`
          : `Settlement statement refreshed (${st.summary.reconciled_count} reconciled record(s)).`,
        { title: isSw ? 'Ripoti Imesasishwa' : 'Settlement Refreshed' }
      )
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kuchuja' : 'Filter Failed' })
    }
  }

  const handleSaveSplit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api.updateCommissionConfig(Number(reservePct), Number(lowePct), Number(postaPct))
      notifySuccess(
        isSw
          ? `Mgawanyo wa mapato (LÖWE Reserve ${reservePct}% / LÖWE Ops ${lowePct}% / POSTA ${postaPct}%) umehifadhiwa.`
          : `Premium allocation updated (LÖWE Reserve ${reservePct}% / LÖWE Ops ${lowePct}% / POSTA ${postaPct}%).`,
        { title: isSw ? 'Mgawanyo Umehifadhiwa' : 'Split Updated' }
      )
      await loadSectionData()
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kuhifadhi' : 'Split Update Failed' })
    }
  }

  const handleDownloadSettlementCsv = async () => {
    try {
      await api.downloadSettlementCsv(fromDate || undefined, toDate || undefined)
      notifySuccess(
        isSw ? 'Faili la Settlement CSV limepakuliwa.' : 'Settlement statement CSV downloaded.',
        { title: isSw ? 'CSV Imepakuliwa' : 'CSV Exported' }
      )
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kupakua CSV' : 'Export Failed' })
    }
  }

  const handleDownloadSettlementPdf = async () => {
    try {
      await api.downloadSettlementPdf(fromDate || undefined, toDate || undefined)
      notifySuccess(
        isSw ? 'Taarifa rasmi ya Settlement PDF imepakuliwa.' : 'Official Settlement Statement PDF downloaded.',
        { title: isSw ? 'PDF Imepakuliwa' : 'PDF Downloaded' }
      )
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kupakua PDF' : 'Export Failed' })
    }
  }

  // =========================================================================
  // 1. PICKUP & HANDOVER DESK
  // =========================================================================
  if (section === 'handover_desk') {
    const readyCount = shipments.filter((s) => s.delivery_status === 'ARRIVED_BRANCH').length
    const transitCount = shipments.filter((s) => ['BOOKED', 'IN_TRANSIT', 'DISPATCHED'].includes(s.delivery_status)).length
    const okCount = shipments.filter((s) => s.delivery_status === 'DELIVERED_OK').length
    const dispCount = shipments.filter((s) => s.delivery_status === 'DELIVERY_DISPUTED').length

    const filtered = shipments.filter((s) => {
      if (deskFilter === 'READY' && s.delivery_status !== 'ARRIVED_BRANCH') return false
      if (deskFilter === 'TRANSIT' && !['BOOKED', 'IN_TRANSIT', 'DISPATCHED'].includes(s.delivery_status)) return false
      if (deskFilter === 'DISPUTED' && s.delivery_status !== 'DELIVERY_DISPUTED') return false
      if (deskFilter === 'DONE' && s.delivery_status !== 'DELIVERED_OK') return false
      if (!deskSearch.trim()) return true
      const q = deskSearch.toLowerCase()
      return (
        s.posta_tracking_id.toLowerCase().includes(q) ||
        s.insurance_ref.toLowerCase().includes(q) ||
        s.receiver_name.toLowerCase().includes(q) ||
        s.destination.toLowerCase().includes(q)
      )
    })

    return (
      <div>
        <div className="kpi-grid section">
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Tayari Kupokelewa Kaunta' : 'Ready at POSTA Counter'}</div>
            <div className="kpi-num">{readyCount}</div>
            <div className="kpi-sub">ARRIVED_BRANCH</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Safarini / Yamesajiliwa' : 'Booked / In Transit'}</div>
            <div className="kpi-num">{transitCount}</div>
            <div className="kpi-sub">Active transit</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Yamekabidhiwa Salama' : 'Delivered OK'}</div>
            <div className="kpi-num">{okCount}</div>
            <div className="kpi-sub">QR / OTP verified</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Yenye Madai / Uharibifu' : 'Disputed at Counter'}</div>
            <div className="kpi-num">{dispCount}</div>
            <div className="kpi-sub">Auto-claim opened</div>
          </div>
        </div>

        <div className="toolbar-row">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(
              [
                ['ALL', isSw ? 'Yote' : 'All'],
                ['READY', isSw ? 'Tayari Kaunta' : 'Ready for Pickup'],
                ['TRANSIT', isSw ? 'Safarini' : 'In Transit'],
                ['DONE', isSw ? 'Salama' : 'Delivered OK'],
                ['DISPUTED', isSw ? 'Uharibifu' : 'Disputed'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                className={`btn btn-sm ${deskFilter === k ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setDeskFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
          <input
            style={{ maxWidth: 280 }}
            value={deskSearch}
            onChange={(e) => setDeskSearch(e.target.value)}
            placeholder={isSw ? 'Tafuta tracking, mpokeaji, tawi...' : 'Search tracking ID, receiver, branch...'}
          />
        </div>

        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tracking / Ref</th>
                  <th>{isSw ? 'Mpokeaji & Njia' : 'Receiver & Route'}</th>
                  <th>{isSw ? 'Hali ya Safari' : 'Delivery Status'}</th>
                  <th>{isSw ? 'Msimbo wa Sasa' : 'Active Handover'}</th>
                  <th>{isSw ? 'Hatua za Kaunta' : 'Counter Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id}>
                    <td className="mono">
                      <strong>{s.posta_tracking_id}</strong>
                      <div className="muted">{s.insurance_ref}</div>
                    </td>
                    <td>
                      <strong>{s.receiver_name}</strong>
                      <div className="muted">
                        {s.origin} → {s.destination}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`pill ${
                          s.delivery_status === 'DELIVERED_OK'
                            ? 'Approved'
                            : s.delivery_status === 'DELIVERY_DISPUTED'
                            ? 'Declined'
                            : s.delivery_status === 'ARRIVED_BRANCH'
                            ? 'Referred'
                            : 'Pending'
                        }`}
                      >
                        {s.delivery_status}
                      </span>
                    </td>
                    <td className="mono">
                      {s.latest_handover ? (
                        <div>
                          <strong>OTP: {s.latest_handover.otp_code}</strong>
                          <div className="muted">{s.latest_handover.status}</div>
                        </div>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button className="btn btn-outline btn-sm" onClick={() => handleDownloadLabel(s)}>
                          <DownloadIcon size={13} /> {isSw ? 'Sticker' : 'QR Sticker'}
                        </button>
                        {['BOOKED', 'IN_TRANSIT', 'DISPATCHED'].includes(s.delivery_status) && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleMarkMilestone(s, 'ARRIVED_BRANCH')}
                          >
                            {isSw ? 'Umefika Tawi' : 'Mark Arrived'}
                          </button>
                        )}
                        {s.delivery_status !== 'DELIVERED_OK' && s.delivery_status !== 'DELIVERY_DISPUTED' && (
                          <>
                            <button className="btn btn-primary btn-sm" onClick={() => handleMarkHandedOver(s)}>
                              {isSw ? 'Kabidhi (SMS)' : 'Mark Handed Over'}
                            </button>
                            <button className="btn btn-secondary btn-sm" onClick={() => handleOpenHandoverQr(s)}>
                              <QrCodeIcon size={13} /> {isSw ? 'QR / OTP / NIDA' : 'Handover QR / OTP'}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      {isSw ? 'Hakuna mizigo kwenye kichujio hiki.' : 'No parcels match this filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {qrModal && (
          <HandoverQrModal
            lang={lang}
            shipmentId={qrModal.shipmentId}
            trackingId={qrModal.trackingId}
            insuranceRef={qrModal.insuranceRef}
            expectedReceiver={qrModal.expectedReceiver}
            handover={qrModal.handover}
            onOpenCustomerPage={(tok) => {
              setQrModal(null)
              onOpenCustomerHandover(tok)
            }}
            onCompleted={() => loadSectionData()}
            onClose={() => setQrModal(null)}
          />
        )}
      </div>
    )
  }

  // =========================================================================
  // 2. QUOTE & TARIFF CALCULATOR
  // =========================================================================
  if (section === 'quote_calc') {
    const planList: CoveragePlanOut[] =
      plans.length > 0
        ? plans
        : [
            {
              code: 'STANDARD',
              name_en: 'Standard Transit Cover',
              name_sw: 'Bima ya Kawaida ya Usafirishaji',
              rate_adjustment: 0,
              excess_terms: '5% of claim, min TZS 25,000',
              covered_perils_en: ['Total loss in POSTA custody', 'Theft or hijacking', 'Fire, flood, vehicle accident'],
              covered_perils_sw: ['Upotevu kamili', 'Wizi au utekaji', 'Moto, mafuriko au ajali'],
              exclusions_en: [],
              exclusions_sw: [],
            },
            {
              code: 'COMPREHENSIVE',
              name_en: 'Comprehensive All-Risks Cover',
              name_sw: 'Bima Kamili ya Hatari Zote',
              rate_adjustment: 0.0035,
              excess_terms: '5% of claim, min TZS 25,000',
              covered_perils_en: ['All Standard perils', 'Partial accidental damage', 'Short delivery & pilferage'],
              covered_perils_sw: ['Hatari zote za Standard', 'Uharibifu wa sehemu', 'Upungufu wa vitu'],
              exclusions_en: [],
              exclusions_sw: [],
            },
            {
              code: 'FRAGILE_SHIELD',
              name_en: 'Fragile & High-Value Shield',
              name_sw: 'Kinga ya Vitu Vinavyovunjika',
              rate_adjustment: 0.005,
              excess_terms: '10% of claim, min TZS 50,000',
              covered_perils_en: ['Enhanced breakage cover', 'Mandatory pre-dispatch photo guarantee', 'Priority claim'],
              covered_perils_sw: ['Ulinzi wa ziada wa kuvunjika', 'Dhamana ya picha za awali', 'Kipaumbele cha madai'],
              exclusions_en: [],
              exclusions_sw: [],
            },
          ]

    return (
      <div>
        <div className="card section">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <CalculatorIcon size={18} />
              <h2>{isSw ? 'Kikokotoo cha Haraka cha Bima (Kaunta)' : 'Instant Counter Premium Calculator'}</h2>
            </div>
            {rbac.canCreateShipment(user.role) && (
              <button className="btn btn-primary btn-sm" onClick={() => onNavigate('shipments')}>
                {isSw ? 'Endelea Kusajili Mzigo →' : 'Proceed to Register Shipment →'}
              </button>
            )}
          </div>
          <p className="muted" style={{ marginTop: 0 }}>
            {isSw
              ? 'Linganisha bei za mipango yote mitatu papo hapo kabla mteja hajasajili mzigo (ikijumuisha VAT 18%, Regulatory Levy 1% na Stamp Duty).'
              : 'Compare all three coverage plans instantaneously for walk-in customers (inclusive of 18% VAT, 1% Regulatory Levy, and Stamp Duty).'}
          </p>

          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
            <div className="field">
              <label>{isSw ? 'Aina ya Mzigo' : 'Shipment Type'}</label>
              <select value={qType} onChange={(e) => setQType(e.target.value as 'Parcel' | 'Cargo' | 'Letter')}>
                <option value="Parcel">Parcel</option>
                <option value="Cargo">Cargo</option>
                <option value="Letter">{isSw ? 'Barua / Letter (TZS 550)' : 'Letter / Barua (TZS 550)'}</option>
              </select>
            </div>
            {qType === 'Letter' && (
              <div className="field">
                <label>{isSw ? 'Idadi ya Barua' : 'Letter Count'}</label>
                <input
                  type="number"
                  min="1"
                  max="10000"
                  value={qCount}
                  onChange={(e) => setQCount(e.target.value)}
                />
              </div>
            )}
            <div className="field">
              <label>{isSw ? 'Eneo la Safari' : 'Territory'}</label>
              <select value={qTerritory} onChange={(e) => setQTerritory(e.target.value as 'Local' | 'International')}>
                <option value="Local">Local (Tanzania)</option>
                <option value="International">International</option>
              </select>
            </div>
            <div className="field">
              <label>{isSw ? 'Aina ya Bidhaa' : 'Commodity'}</label>
              <select value={qCommodity} onChange={(e) => setQCommodity(e.target.value)}>
                {COMMODITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>{isSw ? 'Thamani ya Mzigo (TZS)' : 'Declared Value (TZS)'}</label>
              <input
                type="number"
                min="1000"
                step="50000"
                value={qValue}
                onChange={(e) => setQValue(e.target.value)}
              />
            </div>
            <div className="field">
              <label>{isSw ? 'Unakokwenda' : 'Destination'}</label>
              <input value={qDest} onChange={(e) => setQDest(e.target.value)} placeholder="e.g. Arusha / Dubai" />
            </div>
          </div>
        </div>

        <div className="plans-grid">
          {planList.map((p) => {
            const est = qResults[p.code]
            return (
              <div key={p.code} className={`card plan-card ${p.code === 'COMPREHENSIVE' ? 'featured' : ''}`}>
                <div className="plan-head">
                  <span className="pill">{p.code}</span>
                  {est && <span className={`risk-badge ${est.risk_class}`}>Risk {est.risk_class}</span>}
                </div>
                <h3 style={{ margin: '10px 0 4px' }}>{isSw ? p.name_sw : p.name_en}</h3>
                <div className="kpi-num" style={{ fontSize: 26, margin: '8px 0 4px' }}>
                  {qLoading ? '...' : est ? `TZS ${fmtTzs(est.total_premium_tzs)}` : '—'}
                </div>
                <div className="muted mono" style={{ fontSize: 11.5, marginBottom: 12 }}>
                  {est
                    ? `Product ${est.product_code} · Rate ${fmtPct(est.base_rate + est.loading_rate + est.plan_rate)}`
                    : p.excess_terms}
                </div>

                {est && (
                  <div style={{ background: 'var(--surface-alt)', borderRadius: 10, padding: '10px 12px', marginBottom: 12 }}>
                    <div className="kv-row" style={{ padding: '4px 0' }}>
                      <span className="kv-label">Net Premium</span>
                      <span className="kv-val mono">TZS {fmtTzs(est.net_premium_tzs)}</span>
                    </div>
                    <div className="kv-row" style={{ padding: '4px 0' }}>
                      <span className="kv-label">VAT + Levy + Stamp</span>
                      <span className="kv-val mono">
                        TZS {fmtTzs(est.vat_tzs + est.levy_tzs + est.stamp_duty_tzs)}
                      </span>
                    </div>
                    <div className="kv-row" style={{ padding: '4px 0', borderBottom: 'none' }}>
                      <span className="kv-label">Excess</span>
                      <span className="kv-val" style={{ fontSize: 11.5 }}>
                        {est.excess_terms}
                      </span>
                    </div>
                  </div>
                )}

                {est && est.referral_flags.length > 0 && (
                  <div className="notice-warn" style={{ fontSize: 11.5, padding: '8px 10px', marginBottom: 10 }}>
                    <strong>Referral:</strong> {est.referral_flags.join(', ')}
                  </div>
                )}

                <ul className="plan-list">
                  {(isSw ? p.covered_perils_sw : p.covered_perils_en).map((item) => (
                    <li key={item}>
                      <CheckCircleIcon size={13} /> <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // =========================================================================
  // 3. POLICIES & CERTIFICATES REGISTRY
  // =========================================================================
  if (section === 'policies') {
    const activePolicies = policies.filter((p) => p.status === 'Active')
    const totalSumInsured = activePolicies.reduce((acc, p) => acc + p.insured_value_tzs, 0)
    const cancelledCount = policies.filter((p) => p.status !== 'Active').length

    const filtered = policies.filter((p) => {
      if (polStatus && p.status !== polStatus) return false
      if (!polSearch.trim()) return true
      const q = polSearch.toLowerCase()
      return (
        p.policy_no.toLowerCase().includes(q) ||
        p.posta_tracking_id.toLowerCase().includes(q) ||
        p.insurance_ref.toLowerCase().includes(q) ||
        p.insured_name.toLowerCase().includes(q)
      )
    })

    return (
      <div>
        <div className="kpi-grid section">
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Vyeti Vilivyo Hai' : 'Active Certificates'}</div>
            <div className="kpi-num">{activePolicies.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Jumla ya Thamani ya Bima' : 'Active Sum Insured (TZS)'}</div>
            <div className="kpi-num">{fmtTzs(totalSumInsured)}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Jumla ya Vyeti Vyote' : 'Total Issued'}</div>
            <div className="kpi-num">{policies.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Vilivyofutwa' : 'Cancelled / Inactive'}</div>
            <div className="kpi-num">{cancelledCount}</div>
          </div>
        </div>

        <div className="toolbar-row">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
            <input
              style={{ maxWidth: 320 }}
              value={polSearch}
              onChange={(e) => setPolSearch(e.target.value)}
              placeholder={isSw ? 'Tafuta namba ya cheti, tracking, jina...' : 'Search policy no, tracking ID, insured...'}
            />
            <select style={{ width: 160 }} value={polStatus} onChange={(e) => setPolStatus(e.target.value)}>
              <option value="">{isSw ? 'Hali zote' : 'All statuses'}</option>
              <option value="Active">Active</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => onNavigate('verify')}>
            <ShieldIcon size={14} /> {isSw ? 'Hakiki Cheti' : 'Public Verify'}
          </button>
        </div>

        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Policy No.</th>
                  <th>Tracking / Ref</th>
                  <th>{isSw ? 'Mwenye Bima' : 'Insured'}</th>
                  <th>{isSw ? 'Thamani (TZS)' : 'Sum Insured'}</th>
                  <th>{isSw ? 'Muda wa Bima' : 'Cover Period'}</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((pol) => (
                  <tr key={pol.id}>
                    <td className="mono">
                      <strong>{pol.policy_no}</strong>
                      <div className="muted">{pol.product_code}</div>
                    </td>
                    <td className="mono">
                      {pol.posta_tracking_id}
                      <div className="muted">{pol.insurance_ref}</div>
                    </td>
                    <td>{pol.insured_name}</td>
                    <td className="mono">TZS {fmtTzs(pol.insured_value_tzs)}</td>
                    <td className="mono">
                      {pol.cover_start.slice(0, 10)} → {pol.cover_end.slice(0, 10)}
                    </td>
                    <td>
                      <span className={`pill ${pol.status}`}>{pol.status}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() =>
                            setCertModal({
                              policy: pol,
                              shipment: shipments.find((s) => s.id === pol.shipment_id),
                            })
                          }
                        >
                          {isSw ? 'Angalia' : 'View'}
                        </button>
                        <button className="btn btn-secondary btn-sm" onClick={() => handleDownloadPolicyPdf(pol.policy_no)}>
                          <DownloadIcon size={13} /> PDF
                        </button>
                        {pol.status === 'Active' && rbac.canCancelPolicy(user.role) && (
                          <button className="btn btn-danger-outline btn-sm" onClick={() => handleProposeCancel(pol.policy_no)}>
                            {isSw ? 'Futa' : 'Cancel'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="muted">
                      {isSw ? 'Hakuna vyeti vilivyopatikana.' : 'No certificates found.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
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

  // =========================================================================
  // 4. COMMISSION & SETTLEMENT STATEMENT
  // =========================================================================
  if (section === 'settlement') {
    const canEditSplit = ['finance', 'lowe_admin', 'super_admin', 'sys_admin'].includes(user.role)
    return (
      <div>
        <div className="toolbar-row">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input type="date" style={{ width: 150 }} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <input type="date" style={{ width: 150 }} value={toDate} onChange={(e) => setToDate(e.target.value)} />
            <button className="btn btn-outline btn-sm" onClick={handleFilterSettlement}>
              {isSw ? 'Chuja Tarehe' : 'Filter Range'}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-secondary btn-sm" onClick={handleDownloadSettlementCsv}>
              <DownloadIcon size={13} /> Settlement CSV
            </button>
            <button className="btn btn-primary btn-sm" onClick={handleDownloadSettlementPdf}>
              <DownloadIcon size={13} /> Statement PDF
            </button>
            <button className="btn btn-outline btn-sm" onClick={() => window.print()}>
              <PrintIcon size={13} /> {isSw ? 'Chapisha' : 'Print'}
            </button>
          </div>
        </div>

        {settlement && (
          <>
            <div className="kpi-grid section">
              <div className="kpi-card">
                <div className="kpi-label">LÖWE Claims Reserve ({settlement.split_config.claims_reserve_pct}%)</div>
                <div className="kpi-num">{fmtTzs(settlement.summary.claims_reserve_total_tzs)}</div>
                <div className="kpi-sub">Direct Claims Payout Pool (TZS)</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">LÖWE Operations ({settlement.split_config.lowe_share_pct}%)</div>
                <div className="kpi-num">{fmtTzs(settlement.summary.lowe_commission_tzs)}</div>
                <div className="kpi-sub">Operating Revenue (TZS)</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">POSTA Partner Share ({settlement.split_config.posta_share_pct}%)</div>
                <div className="kpi-num">{fmtTzs(settlement.summary.posta_distribution_share_tzs)}</div>
                <div className="kpi-sub">Distribution Share (TZS)</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">{isSw ? 'Kodi & Tozo (VAT/Levy)' : 'Taxes & Levies'}</div>
                <div className="kpi-num">{fmtTzs(settlement.summary.total_taxes_levies_tzs)}</div>
                <div className="kpi-sub">{settlement.summary.reconciled_count} reconciled tx</div>
              </div>
            </div>

            {canEditSplit && (
              <div className="card section">
                <h2>{isSw ? 'Mipangilio ya Mgawanyo wa Mapato (Lazima Iwe 100%)' : 'Premium Allocation Configuration (Must Total 100%)'}</h2>
                <form onSubmit={handleSaveSplit} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <div className="field" style={{ width: 165 }}>
                    <label>LÖWE Claims Reserve (%)</label>
                    <input type="number" step="0.5" value={reservePct} onChange={(e) => setReservePct(e.target.value)} required />
                  </div>
                  <div className="field" style={{ width: 155 }}>
                    <label>LÖWE Operations (%)</label>
                    <input type="number" step="0.5" value={lowePct} onChange={(e) => setLowePct(e.target.value)} required />
                  </div>
                  <div className="field" style={{ width: 140 }}>
                    <label>POSTA Share (%)</label>
                    <input type="number" step="0.5" value={postaPct} onChange={(e) => setPostaPct(e.target.value)} required />
                  </div>
                  <button className="btn btn-primary" type="submit">
                    {isSw ? 'Hifadhi Mgawanyo' : 'Save Allocation'}
                  </button>
                </form>
              </div>
            )}

            <div className="card">
              <h2>{isSw ? 'Mchanganuo wa Malipo Yaliyohakikiwa' : 'Itemized Reconciled Settlement Ledger'}</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Payment / Policy</th>
                      <th>Branch / Product</th>
                      <th>Reconciled (TZS)</th>
                      <th>Net Basis</th>
                      <th>LÖWE Reserve</th>
                      <th>LÖWE Ops</th>
                      <th>POSTA</th>
                    </tr>
                  </thead>
                  <tbody>
                    {settlement.items.map((it) => (
                      <tr key={it.payment_ref}>
                        <td className="mono">
                          <strong>{it.payment_ref}</strong>
                          <div className="muted">{it.policy_no}</div>
                        </td>
                        <td>
                          {it.branch_name}
                          <div className="muted mono">{it.product_code}</div>
                        </td>
                        <td className="mono">{fmtTzs(it.amount_tzs)}</td>
                        <td className="mono">{fmtTzs(it.net_premium_basis_tzs)}</td>
                        <td className="mono">{fmtTzs(it.claims_reserve_tzs)}</td>
                        <td className="mono">{fmtTzs(it.lowe_commission_tzs)}</td>
                        <td className="mono">{fmtTzs(it.posta_share_tzs)}</td>
                      </tr>
                    ))}
                    {settlement.items.length === 0 && (
                      <tr>
                        <td colSpan={7} className="muted">
                          {isSw ? 'Hakuna malipo yaliyohakikiwa kwenye kipindi hiki.' : 'No reconciled payments in this date range.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    )
  }

  // =========================================================================
  // 5. DISPUTED DELIVERIES & PHOTO EVIDENCE
  // =========================================================================
  if (section === 'evidence') {
    const cases = shipments.filter((s) => s.delivery_status === 'DELIVERY_DISPUTED' || s.media.length > 0)
    const disputedOnly = shipments.filter((s) => s.delivery_status === 'DELIVERY_DISPUTED')

    return (
      <div>
        <div className="kpi-grid section">
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Uharibifu Uliorekodiwa Kaunta' : 'Counter Disputes'}</div>
            <div className="kpi-num">{disputedOnly.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Mizigo Yenye Picha za Ushahidi' : 'Photo-Documented Parcels'}</div>
            <div className="kpi-num">{cases.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Madai Yaliyo Wazi' : 'Total Claims in Register'}</div>
            <div className="kpi-num">{claims.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Jumla ya Picha Zote' : 'Total Photos Stored'}</div>
            <div className="kpi-num">{shipments.reduce((acc, s) => acc + s.media.length, 0)}</div>
          </div>
        </div>

        {cases.length === 0 && (
          <div className="card">
            <p className="muted" style={{ margin: 0 }}>
              {isSw
                ? 'Hakuna picha za ushahidi au mizigo yenye mgogoro bado. Pakia picha za awali POSTA au fanya ukaguzi wa QR/OTP.'
                : 'No photo-documented parcels or disputed deliveries yet. Upload dispatch photos at POSTA or test a counter dispute via QR/OTP.'}
            </p>
          </div>
        )}

        {cases.map((s) => {
          const dispatchPhotos = s.media.filter((m) => m.stage === 'DISPATCH')
          const arrivalPhotos = s.media.filter((m) => m.stage !== 'DISPATCH')
          const linkedClaim = claims.find((c) => c.shipment_id === s.id)
          return (
            <div key={s.id} className="card section">
              <div className="card-header">
                <div>
                  <h2 style={{ marginBottom: 4 }}>
                    <span className="mono">{s.posta_tracking_id}</span> · {s.origin} → {s.destination}
                  </h2>
                  <div className="muted">
                    {s.commodity} · Declared TZS {fmtTzs(s.declared_value_tzs)} · Plan {s.plan_code}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className={`pill ${s.delivery_status === 'DELIVERY_DISPUTED' ? 'Declined' : 'Approved'}`}>
                    {s.delivery_status}
                  </span>
                  {linkedClaim && (
                    <button className="btn btn-primary btn-sm" onClick={() => onNavigate('claims')}>
                      Open Claim {linkedClaim.claim_no} →
                    </button>
                  )}
                </div>
              </div>

              <div className="two-col-equal">
                <div style={{ background: 'var(--surface-alt)', borderRadius: 12, padding: 14 }}>
                  <div className="kv-label" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CameraIcon size={14} /> {isSw ? 'Picha za Awali (Kabla ya Safari — POSTA)' : 'Pre-Dispatch Photos (POSTA Counter)'} ({dispatchPhotos.length})
                  </div>
                  {dispatchPhotos.length > 0 ? (
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {dispatchPhotos.map((p) => (
                        <a key={p.id} href={p.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
                          <img
                            src={p.url}
                            alt={p.filename}
                            style={{ width: 112, height: 112, objectFit: 'cover', borderRadius: 10, display: 'block' }}
                          />
                          <div className="muted mono" style={{ fontSize: 10, marginTop: 4 }}>
                            {p.uploaded_at.slice(0, 16).replace('T', ' ')}
                          </div>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <div className="muted">{isSw ? 'Hakuna picha za awali zilizopakiwa.' : 'No pre-dispatch photos uploaded.'}</div>
                  )}
                </div>

                <div style={{ background: 'var(--surface-alt)', borderRadius: 12, padding: 14 }}>
                  <div className="kv-label" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CameraIcon size={14} /> {isSw ? 'Picha za Ufiko / Uharibifu (Kaunta ya Mwisho)' : 'Arrival / Dispute Photos (Pickup Counter)'} ({arrivalPhotos.length})
                  </div>
                  {arrivalPhotos.length > 0 ? (
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {arrivalPhotos.map((p) => (
                        <a key={p.id} href={p.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
                          <img
                            src={p.url}
                            alt={p.filename}
                            style={{ width: 112, height: 112, objectFit: 'cover', borderRadius: 10, display: 'block' }}
                          />
                          <div className="muted mono" style={{ fontSize: 10, marginTop: 4 }}>
                            {p.stage} · {p.uploaded_at.slice(0, 16).replace('T', ' ')}
                          </div>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <div className="muted">{isSw ? 'Hakuna picha za uharibifu kaunta.' : 'No counter arrival/damage photos.'}</div>
                  )}
                  {s.latest_handover?.condition_notes && (
                    <div className="notice-warn" style={{ marginTop: 10, marginBottom: 0, fontSize: 12 }}>
                      <strong>{isSw ? 'Maelezo ya Mpokeaji:' : 'Receiver Notes:'}</strong> {s.latest_handover.condition_notes}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  // =========================================================================
  // 6. BRANCH ANALYTICS & LOSS RATIO
  // =========================================================================
  if (section === 'analytics') {
    const branches = analytics?.branches || []
    const highRiskCount = branches.filter((b) => b.high_risk_alert).length
    const totalShipments = branches.reduce((acc, b) => acc + b.shipment_count, 0)
    const totalDisputes = branches.reduce((acc, b) => acc + b.disputed_deliveries, 0)

    return (
      <div>
        <div className="kpi-grid section">
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Matawi Yanayofanya Kazi' : 'Active Branches'}</div>
            <div className="kpi-num">{branches.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Jumla ya Mizigo' : 'Total Tracked Shipments'}</div>
            <div className="kpi-num">{totalShipments}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Uharibifu Uliorekodiwa' : 'Disputed Deliveries'}</div>
            <div className="kpi-num">{totalDisputes}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{isSw ? 'Tahadhari za Hatari (Loss Ratio)' : 'High-Risk Branch Alerts'}</div>
            <div className="kpi-num">{highRiskCount}</div>
          </div>
        </div>

        {analytics && (
          <div className="two-col-equal section">
            <div className="card">
              <h2>{isSw ? 'Malipo ya Bima kwa Bidhaa' : 'Quoted Premium by Product'}</h2>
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
              <h2>{isSw ? 'Mtiririko wa Uwasilishaji' : 'Parcel Delivery Funnel'}</h2>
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

        <div className="card">
          <h2>{isSw ? 'Utendaji wa Matawi ya POSTA & Loss Ratio' : 'POSTA Branch Performance & Loss Ratio Monitor'}</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Shipments</th>
                  <th>Declared Value</th>
                  <th>Reconciled Premium</th>
                  <th>Claims / Disputes</th>
                  <th>Damage Rate</th>
                  <th>Loss Ratio</th>
                  <th>Risk Alert</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((b) => (
                  <tr key={b.branch_name}>
                    <td>
                      <strong>{b.branch_name}</strong>
                    </td>
                    <td className="mono">{b.shipment_count}</td>
                    <td className="mono">TZS {fmtTzs(b.declared_value_tzs)}</td>
                    <td className="mono">TZS {fmtTzs(b.reconciled_premium_tzs)}</td>
                    <td className="mono">
                      {b.claims_count} / {b.disputed_deliveries}
                    </td>
                    <td className="mono">{b.damage_rate_pct.toFixed(1)}%</td>
                    <td className="mono">{b.loss_ratio_pct.toFixed(1)}%</td>
                    <td>
                      <span className={`pill ${b.high_risk_alert ? 'Declined' : 'Approved'}`}>
                        {b.high_risk_alert ? 'HIGH RISK' : 'Healthy'}
                      </span>
                    </td>
                  </tr>
                ))}
                {branches.length === 0 && (
                  <tr>
                    <td colSpan={8} className="muted">
                      No branch analytics available yet.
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

  // =========================================================================
  // 7. CUSTOMER SMS / WHATSAPP LOG
  // =========================================================================
  const filteredSms = notifs.filter((n) => {
    if (smsChannel && n.channel !== smsChannel) return false
    if (!smsSearch.trim()) return true
    const q = smsSearch.toLowerCase()
    return (
      n.recipient_name.toLowerCase().includes(q) ||
      n.recipient_phone.toLowerCase().includes(q) ||
      n.event_type.toLowerCase().includes(q) ||
      n.message_body.toLowerCase().includes(q)
    )
  })

  return (
    <div>
      <div className="kpi-grid section">
        <div className="kpi-card">
          <div className="kpi-label">{isSw ? 'Jumla ya SMS/WhatsApp' : 'Total Customer Alerts'}</div>
          <div className="kpi-num">{notifs.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">SMS (Feature-Phone Ready)</div>
          <div className="kpi-num">{notifs.filter((n) => n.channel === 'SMS').length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">WhatsApp Alerts</div>
          <div className="kpi-num">{notifs.filter((n) => n.channel === 'WHATSAPP').length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Pickup OTP Alerts</div>
          <div className="kpi-num">{notifs.filter((n) => n.event_type.includes('OTP') || n.event_type.includes('HANDOVER')).length}</div>
        </div>
      </div>

      <div className="toolbar-row">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
          <input
            style={{ maxWidth: 320 }}
            value={smsSearch}
            onChange={(e) => setSmsSearch(e.target.value)}
            placeholder={isSw ? 'Tafuta namba ya simu, jina, OTP...' : 'Search phone, customer name, OTP, event...'}
          />
          <select style={{ width: 160 }} value={smsChannel} onChange={(e) => setSmsChannel(e.target.value)}>
            <option value="">All Channels</option>
            <option value="SMS">SMS</option>
            <option value="WHATSAPP">WhatsApp</option>
          </select>
        </div>
        <button className="btn btn-outline btn-sm" onClick={() => loadSectionData()}>
          {isSw ? 'Onyesha Upya' : 'Refresh Log'}
        </button>
      </div>

      <div className="card">
        <h2>{isSw ? 'Kumbukumbu ya SMS / WhatsApp za Wateja' : 'Customer SMS & WhatsApp Outbox'}</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time (UTC)</th>
                <th>Channel / Event</th>
                <th>Customer</th>
                <th>Message Sent</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredSms.map((n) => (
                <tr key={n.id}>
                  <td className="mono">{n.created_at.slice(0, 19).replace('T', ' ')}</td>
                  <td>
                    <span className="pill">{n.channel}</span>
                    <div className="muted mono" style={{ marginTop: 3 }}>
                      {n.event_type}
                    </div>
                  </td>
                  <td>
                    <strong>{n.recipient_name}</strong>
                    <div className="muted mono">{n.recipient_phone}</div>
                  </td>
                  <td style={{ maxWidth: 420 }}>{n.message_body}</td>
                  <td>
                    <span className="pill Approved">{n.status}</span>
                  </td>
                </tr>
              ))}
              {filteredSms.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    {isSw
                      ? 'Hakuna ujumbe uliopatikana bado. Sajili mzigo au washa Pickup OTP kuona SMS hapa.'
                      : 'No customer alerts logged yet. Register a shipment or activate a Pickup OTP to see messages here.'}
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
