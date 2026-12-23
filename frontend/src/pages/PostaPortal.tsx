import React, { useEffect, useState } from 'react'
import {
  api,
  CoveragePlanOut,
  fmtPct,
  fmtTzs,
  HandoverSummaryOut,
  PolicyOut,
  ShipmentDetail,
  TariffOut,
} from '../api/client'
import { CertificateModal } from '../components/CertificateModal'
import { ContractModal } from '../components/ContractModal'
import { HandoverQrModal } from '../components/HandoverQrModal'
import { CameraIcon, DocumentIcon, DownloadIcon, PlusIcon, ShieldIcon, XIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { PaginationBar } from '../components/PaginationBar'
import { ALL_POSTA_BRANCHES } from '../data/postaBranches'
import { Lang, t } from '../i18n/translations'

interface Props {
  lang: Lang
  userBranch?: string | null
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

export const PostaPortal: React.FC<Props> = ({ lang, userBranch, onOpenCustomerHandover }) => {
  const { notifySuccess, notifyError } = useNotify()
  const [shipments, setShipments] = useState<ShipmentDetail[]>([])
  const [tariff, setTariff] = useState<TariffOut | null>(null)
  const [plans, setPlans] = useState<CoveragePlanOut[]>([])
  const [contractVersion, setContractVersion] = useState('LIPCAMS-CONTRACT-v1.0')
  const [searchQ, setSearchQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 15
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showTariffModal, setShowTariffModal] = useState(false)
  const [showContractModal, setShowContractModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Shipment form state
  const [tracking, setTracking] = useState('')
  const [shipType, setShipType] = useState<'Parcel' | 'Cargo' | 'Letter'>('Parcel')
  const [itemCount, setItemCount] = useState('1')
  const [territory, setTerritory] = useState<'Local' | 'International'>('Local')
  const [productCode, setProductCode] = useState('')
  const [planCode, setPlanCode] = useState<'STANDARD' | 'COMPREHENSIVE' | 'FRAGILE_SHIELD'>('STANDARD')
  const [commodity, setCommodity] = useState('General merchandise')
  const [senderName, setSenderName] = useState('')
  const [senderPhone, setSenderPhone] = useState('')
  const [senderEmail, setSenderEmail] = useState('')
  const [receiverName, setReceiverName] = useState('')
  const [receiverPhone, setReceiverPhone] = useState('')
  const [receiverEmail, setReceiverEmail] = useState('')
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [weight, setWeight] = useState('1')
  const [declaredValue, setDeclaredValue] = useState('')
  const [packagingNotes, setPackagingNotes] = useState('')
  const [description, setDescription] = useState('')
  const [dispatchPhoto, setDispatchPhoto] = useState<File | null>(null)
  const [contractAccepted, setContractAccepted] = useState(true)
  const [consent, setConsent] = useState(true)

  const [liveQuote, setLiveQuote] = useState<{
    product_code: string
    plan_code: string
    base_rate: number
    loading_rate: number
    total_premium_tzs: number
    risk_class: string
    referral_flags: string[]
    excess_terms: string
    min_premium_applied: boolean
  } | null>(null)

  const [certModal, setCertModal] = useState<{ policy: PolicyOut; shipment: ShipmentDetail } | null>(null)
  const [qrModal, setQrModal] = useState<{
    shipmentId: number
    trackingId: string
    insuranceRef: string
    expectedReceiver: string
    handover: HandoverSummaryOut
  } | null>(null)

  const loadData = async () => {
    try {
      const [sList, tActive, plansRes] = await Promise.all([
        api.listShipments(),
        api.getActiveTariff(),
        api.listPlans(),
      ])
      setShipments(sList)
      setTariff(tActive)
      setPlans(plansRes.plans)
      setContractVersion(plansRes.contract_version)
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakia Mizigo' : 'Could Not Load Shipments' })
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    const val = Number(declaredValue)
    if (!showCreateModal || !val || val <= 0) {
      setLiveQuote(null)
      return
    }
    const timer = setTimeout(() => {
      api
        .estimateQuote({
          product_code: productCode || null,
          plan_code: planCode,
          shipment_type: shipType,
          territory,
          commodity,
          item_count: Math.max(1, Number(itemCount) || 1),
          declared_value_tzs: val,
          sender_name: senderName || undefined,
          destination: destination || undefined,
        })
        .then(setLiveQuote)
        .catch(() => setLiveQuote(null))
    }, 200)
    return () => clearTimeout(timer)
  }, [showCreateModal, declaredValue, shipType, itemCount, territory, commodity, productCode, planCode, senderName, destination])

  const resetForm = () => {
    setTracking('')
    setProductCode('')
    setPlanCode('STANDARD')
    setSenderName('')
    setSenderPhone('')
    setSenderEmail('')
    setReceiverName('')
    setReceiverPhone('')
    setReceiverEmail('')
    setOrigin('')
    setDestination('')
    setWeight('1')
    setItemCount('1')
    setDeclaredValue('')
    setPackagingNotes('')
    setDescription('')
    setDispatchPhoto(null)
    setLiveQuote(null)
  }

  const handleSubmitShipment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!contractAccepted) {
      notifyError(
        lang === 'sw'
          ? 'Tafadhali soma na ukubali Mkataba wa Bima ya Usafirishaji kwanza.'
          : 'Please review and accept the Transit Insurance Contract first.',
        { title: lang === 'sw' ? 'Mkataba Unahitajika' : 'Contract Acceptance Required' }
      )
      return
    }
    setSubmitting(true)
    try {
      const created = await api.createShipment({
        posta_tracking_id: tracking.trim() || null,
        product_code: productCode || null,
        plan_code: planCode,
        contract_accepted: contractAccepted,
        shipment_type: shipType,
        territory,
        commodity,
        sender_name: senderName,
        sender_phone: senderPhone || null,
        sender_email: senderEmail || null,
        receiver_name: receiverName,
        receiver_phone: receiverPhone || null,
        receiver_email: receiverEmail || null,
        origin,
        destination,
        weight_kg: Number(weight || 0),
        item_count: Math.max(1, Number(itemCount) || 1),
        declared_value_tzs: Number(declaredValue),
        packaging_notes: packagingNotes || null,
        description: description || null,
        branch_name: userBranch || 'POSTA Branch',
        consent_given: consent,
      })

      if (dispatchPhoto) {
        await api.uploadShipmentMedia(created.id, dispatchPhoto, 'DISPATCH', 'Pre-dispatch counter inspection photo')
      }

      notifySuccess(
        lang === 'sw'
          ? `Mzigo umesajiliwa kikamilifu · Tracking: ${created.posta_tracking_id} · Mpango ${created.plan_code} · Ada TZS ${fmtTzs(
              created.latest_quote?.total_premium_tzs
            )} · Risk ${created.latest_decision?.risk_class || 'B'}.`
          : `Shipment registered · Tracking: ${created.posta_tracking_id} · Plan ${created.plan_code} · Premium TZS ${fmtTzs(
              created.latest_quote?.total_premium_tzs
            )} · Risk ${created.latest_decision?.risk_class || 'B'}.`,
        {
          title: lang === 'sw' ? 'Mzigo Umesajiliwa' : 'Shipment Registered',
          refCode: `${created.posta_tracking_id} · ${created.insurance_ref}`,
        }
      )
      resetForm()
      setShowCreateModal(false)
      await loadData()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Usajili wa Mzigo Umeshindikana' : 'Registration Failed' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleUploadPhoto = async (shipmentId: number, file: File | null) => {
    if (!file) return
    try {
      await api.uploadShipmentMedia(shipmentId, file, 'DISPATCH', 'POSTA pre-dispatch condition photo')
      notifySuccess(
        lang === 'sw'
          ? `Picha ya mzigo '${file.name}' imehifadhiwa kikamilifu.`
          : `Dispatch condition photo '${file.name}' uploaded successfully.`,
        { title: lang === 'sw' ? 'Picha Imepakiwa' : 'Photo Uploaded' }
      )
      await loadData()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakia Picha' : 'Photo Upload Failed' })
    }
  }

  const handleGenerateQr = async (s: ShipmentDetail) => {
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
        lang === 'sw'
          ? `Namba ya siri (6-Digit OTP) na QR ya kukabidhi mzigo ${s.posta_tracking_id} zimewashwa kwa dakika 30.`
          : `Pickup QR & 6-digit OTP generated for ${s.posta_tracking_id} (valid for 30 minutes).`,
        { title: lang === 'sw' ? 'QR & OTP Ziko Tayari' : 'Pickup Code Active', refCode: `OTP: ${ho.otp_code}` }
      )
      await loadData()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kuwasha QR/OTP' : 'Handover Code Failed' })
    }
  }

  const handleMarkHandedOver = async (s: ShipmentDetail) => {
    try {
      const res = await api.markHandedOver(s.id)
      notifySuccess(
        lang === 'sw'
          ? `Mzigo ${s.posta_tracking_id} umekabidhiwa! SMS yenye kiungo cha e-Service na msimbo imetumwa.`
          : `Shipment ${s.posta_tracking_id} marked as handed over! Verification & claim link SMS queued.`,
        {
          title: lang === 'sw' ? 'Umekabidhiwa & SMS Imetumwa' : 'Handed Over · SMS Sent',
          refCode: `Code: ${res.otp_code}`,
        }
      )
      await loadData()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Hatua Haikukamilika' : 'Action Failed' })
    }
  }

  const handleTransitMilestone = async (s: ShipmentDetail, nextStatus: string) => {
    try {
      await api.updateTransitStatus(s.id, nextStatus, s.destination)
      notifySuccess(
        lang === 'sw'
          ? `Hali ya safari ya mzigo ${s.posta_tracking_id} imesasishwa kuwa ${nextStatus}.`
          : `Transit milestone for ${s.posta_tracking_id} updated to ${nextStatus}.`,
        { title: lang === 'sw' ? 'Safari Imesasishwa' : 'Transit Updated', refCode: s.posta_tracking_id }
      )
      await loadData()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kusasisha Safari' : 'Transit Update Failed' })
    }
  }

  const handleDownloadLabel = async (s: ShipmentDetail) => {
    try {
      await api.downloadParcelLabel(s.id, s.posta_tracking_id)
      notifySuccess(
        lang === 'sw'
          ? `Sticker ya QR kwa mzigo ${s.posta_tracking_id} imepakuliwa.`
          : `Parcel QR label for ${s.posta_tracking_id} downloaded.`,
        { title: lang === 'sw' ? 'Sticker Imepakuliwa' : 'Label Downloaded', refCode: s.posta_tracking_id }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakua Sticker' : 'Label Download Failed' })
    }
  }

  const selectedPlanObj = plans.find((p) => p.code === planCode) || plans[0]

  const totalDeclared = shipments.reduce((acc, s) => acc + s.declared_value_tzs, 0)
  const awaitingCount = shipments.filter((s) => ['Pending', 'Referred'].includes(s.status)).length
  const issuedCount = shipments.filter((s) => ['Approved', 'Issued'].includes(s.status)).length

  const filtered = shipments.filter((s) => {
    if (statusFilter && s.status !== statusFilter) return false
    if (!searchQ.trim()) return true
    const q = searchQ.toLowerCase()
    return (
      s.posta_tracking_id.toLowerCase().includes(q) ||
      s.insurance_ref.toLowerCase().includes(q) ||
      s.sender_name.toLowerCase().includes(q) ||
      s.origin.toLowerCase().includes(q) ||
      s.destination.toLowerCase().includes(q)
    )
  })
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginatedShipments = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  return (
    <div>
      {/* POSTA KPI Strip (includes Declared Value TZS from spec/demo) */}
      <div className="kpi-grid section">
        <div className="kpi-card">
          <div className="kpi-label">{t(lang, 'kpi_registered')}</div>
          <div className="kpi-num">{shipments.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t(lang, 'kpi_awaiting')}</div>
          <div className="kpi-num">{awaitingCount}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t(lang, 'kpi_issued')}</div>
          <div className="kpi-num">{issuedCount}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t(lang, 'kpi_declared')}</div>
          <div className="kpi-num">{fmtTzs(totalDeclared)}</div>
        </div>
      </div>

      <div className="toolbar-row">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
          <input
            style={{ maxWidth: 300 }}
            value={searchQ}
            onChange={(e) => {
              setSearchQ(e.target.value)
              setPage(1)
            }}
            placeholder="Search tracking ID, reference, sender, route..."
          />
          <select
            style={{ width: 160 }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All statuses</option>
            <option value="Pending">Pending</option>
            <option value="Referred">Referred</option>
            <option value="Approved">Approved</option>
            <option value="Issued">Issued</option>
            <option value="Declined">Declined</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary" onClick={() => setShowTariffModal(true)}>
            {t(lang, 'tariff_guide')}
          </button>
          <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
            <PlusIcon size={15} /> {t(lang, 'register_title')}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tracking / Ref</th>
                <th>Product &amp; Route</th>
                <th>Plan / Value</th>
                <th>Cover Status</th>
                <th>Delivery &amp; Photos</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedShipments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">
                    No shipments found.
                  </td>
                </tr>
              ) : (
                paginatedShipments.map((s) => (
                  <tr key={s.id}>
                    <td className="mono">
                      <strong>{s.posta_tracking_id}</strong>
                      <div className="muted">{s.insurance_ref}</div>
                    </td>
                    <td>
                      <span className="pill">{s.product_code}</span> {s.origin} → {s.destination}
                      <div className="muted">
                        {s.sender_name} · {s.commodity}
                      </div>
                    </td>
                    <td className="mono">
                      <div>
                        <span className="pill">{s.plan_code}</span>
                      </div>
                      <div style={{ marginTop: 4 }}>TZS {fmtTzs(s.declared_value_tzs)}</div>
                      <div className="muted">Prem: TZS {fmtTzs(s.latest_quote?.total_premium_tzs)}</div>
                    </td>
                    <td>
                      <span className={`pill ${s.status}`}>{s.status}</span>{' '}
                      <span className={`risk-badge ${s.latest_decision?.risk_class || 'B'}`}>
                        {s.latest_decision?.risk_class || 'B'}
                      </span>
                      {s.policy && (
                        <div style={{ marginTop: 4 }}>
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => setCertModal({ policy: s.policy!, shipment: s })}
                          >
                            {s.policy.policy_no}
                          </button>
                        </div>
                      )}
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
                      <div className="muted" style={{ marginTop: 4 }}>
                        Photos: {s.media.length}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => handleDownloadLabel(s)}
                          title="Print Insured Parcel / Cargo Sticker with QR"
                        >
                          <DownloadIcon size={13} /> Label
                        </button>
                        <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', marginBottom: 0 }}>
                          <CameraIcon size={13} /> Photo
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            onChange={(e) => handleUploadPhoto(s.id, e.target.files?.[0] || null)}
                          />
                        </label>
                        {s.delivery_status === 'BOOKED' && (
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => handleTransitMilestone(s, 'IN_TRANSIT')}
                          >
                            Dispatch
                          </button>
                        )}
                        {!['DELIVERED_OK', 'DELIVERY_DISPUTED'].includes(s.delivery_status) && (
                          <>
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => handleMarkHandedOver(s)}
                              title="Mark as handed over and send e-Service claim/verify link via SMS"
                            >
                              {lang === 'sw' ? 'Kabidhi (SMS)' : 'Mark Handed Over'}
                            </button>
                            <button className="btn btn-secondary btn-sm" onClick={() => handleGenerateQr(s)}>
                              <ShieldIcon size={13} /> Handover / QR
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationBar
          lang={lang}
          page={currentPage}
          pageSize={PAGE_SIZE}
          totalItems={filtered.length}
          onPageChange={setPage}
        />
      </div>

      {/* New Shipment Modal */}
      {showCreateModal && (
        <div className="modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t(lang, 'register_title')}</h2>
              <button className="icon-close-btn" onClick={() => setShowCreateModal(false)}>
                <XIcon />
              </button>
            </div>

            <form onSubmit={handleSubmitShipment}>
              <div className="form-grid">
                <div className="field">
                  <label>
                    {t(lang, 'tracking_id')}{' '}
                    <span className="muted" style={{ fontWeight: 400 }}>
                      ({lang === 'sw' ? 'Acha wazi itengenezwe otomatiki' : 'leave blank to auto-generate'})
                    </span>
                  </label>
                  <input
                    value={tracking}
                    onChange={(e) => setTracking(e.target.value)}
                    placeholder={
                      lang === 'sw'
                        ? 'Otomatiki (mf. TZP20261214-0001) au andika ya POSTA'
                        : 'Auto-generated (e.g. TZP20261214-0001) or enter POSTA ID'
                    }
                  />
                </div>
                <div className="field">
                  <label>Insurance Coverage Plan *</label>
                  <select
                    value={planCode}
                    onChange={(e) =>
                      setPlanCode(e.target.value as 'STANDARD' | 'COMPREHENSIVE' | 'FRAGILE_SHIELD')
                    }
                  >
                    <option value="STANDARD">STANDARD — Basic Transit Cover (+0.00%)</option>
                    <option value="COMPREHENSIVE">COMPREHENSIVE — All-Risks Cover (+0.35%)</option>
                    <option value="FRAGILE_SHIELD">FRAGILE_SHIELD — Fragile &amp; High-Value (+0.50%)</option>
                  </select>
                </div>
                <div className="field">
                  <label>{t(lang, 'shipment_type')}</label>
                  <select
                    value={shipType}
                    onChange={(e) => {
                      const nextType = e.target.value as 'Parcel' | 'Cargo' | 'Letter'
                      setShipType(nextType)
                      if (nextType === 'Letter' && !declaredValue) {
                        setDeclaredValue('550')
                        setCommodity('Documents')
                      }
                    }}
                  >
                    <option value="Parcel">Parcel</option>
                    <option value="Cargo">Cargo</option>
                    <option value="Letter">{lang === 'sw' ? 'Barua / Letter (TZS 550)' : 'Letter / Barua (TZS 550)'}</option>
                  </select>
                </div>
                {shipType === 'Letter' && (
                  <div className="field">
                    <label>{lang === 'sw' ? 'Idadi ya Barua (TZS 550/barua)' : 'Number of Letters (TZS 550 each)'}</label>
                    <input
                      type="number"
                      min="1"
                      max="10000"
                      value={itemCount}
                      onChange={(e) => setItemCount(e.target.value)}
                      required
                    />
                  </div>
                )}
                <div className="field">
                  <label>{t(lang, 'territory')}</label>
                  <select
                    value={territory}
                    onChange={(e) => setTerritory(e.target.value as 'Local' | 'International')}
                  >
                    <option value="Local">Local</option>
                    <option value="International">International</option>
                  </select>
                </div>
                <div className="field">
                  <label>{t(lang, 'commodity')}</label>
                  <select value={commodity} onChange={(e) => setCommodity(e.target.value)}>
                    {COMMODITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>{t(lang, 'declared_value')}</label>
                  <input
                    type="number"
                    min="1"
                    value={declaredValue}
                    onChange={(e) => setDeclaredValue(e.target.value)}
                    placeholder="e.g. 1500000"
                    required
                  />
                </div>
                <div className="field">
                  <label>{t(lang, 'sender_name')}</label>
                  <input value={senderName} onChange={(e) => setSenderName(e.target.value)} required />
                </div>
                <div className="field">
                  <label>{t(lang, 'sender_phone')}</label>
                  <input value={senderPhone} onChange={(e) => setSenderPhone(e.target.value)} />
                </div>
                <div className="field">
                  <label>{t(lang, 'sender_email')}</label>
                  <input
                    type="email"
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="sender@example.com"
                  />
                </div>
                <div className="field">
                  <label>{t(lang, 'receiver_name')}</label>
                  <input value={receiverName} onChange={(e) => setReceiverName(e.target.value)} required />
                </div>
                <div className="field">
                  <label>{t(lang, 'receiver_phone')}</label>
                  <input value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} />
                </div>
                <div className="field">
                  <label>{t(lang, 'receiver_email')}</label>
                  <input
                    type="email"
                    value={receiverEmail}
                    onChange={(e) => setReceiverEmail(e.target.value)}
                    placeholder="receiver@example.com"
                  />
                </div>
                <div className="field">
                  <label>{t(lang, 'origin')}</label>
                  <input
                    list="lipcams-posta-branches"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="e.g. Dar es Salaam GPO / Kariakoo POSTA"
                    required
                  />
                </div>
                <div className="field">
                  <label>{t(lang, 'destination')}</label>
                  <input
                    list="lipcams-posta-branches"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="e.g. Zanzibar HPO / Arusha HPO / Dubai"
                    required
                  />
                  <datalist id="lipcams-posta-branches">
                    {ALL_POSTA_BRANCHES.map((br) => (
                      <option key={br} value={br} />
                    ))}
                  </datalist>
                </div>
                <div className="field">
                  <label>{t(lang, 'weight')}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>{t(lang, 'product_code')}</label>
                  <select value={productCode} onChange={(e) => setProductCode(e.target.value)}>
                    <option value="">Auto-assign</option>
                    <option value="LPA">LPA — Local Parcel</option>
                    <option value="LTR">LTR — Letter / Barua (TZS 550)</option>
                    <option value="IPA">IPA — International Parcel</option>
                    <option value="LCG">LCG — Local Cargo</option>
                    <option value="ICG">ICG — International Cargo</option>
                    <option value="FCG">FCG — Fragile Cargo</option>
                    <option value="HVC">HVC — High-Value Cargo</option>
                    <option value="SPC">SPC — Special Cargo</option>
                  </select>
                </div>
                <div className="field">
                  <label>{t(lang, 'packaging_notes')}</label>
                  <input value={packagingNotes} onChange={(e) => setPackagingNotes(e.target.value)} />
                </div>
                <div className="field">
                  <label>Pre-Dispatch Photo (Condition Proof)</label>
                  <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', marginBottom: 0 }}>
                    <CameraIcon size={14} /> {dispatchPhoto ? dispatchPhoto.name : 'Attach Dispatch Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => setDispatchPhoto(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
                <div className="field full">
                  <label>{t(lang, 'goods_desc')}</label>
                  <textarea value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
                <div className="field full">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500 }}>
                      <input
                        type="checkbox"
                        checked={contractAccepted}
                        onChange={(e) => setContractAccepted(e.target.checked)}
                        style={{ width: 'auto' }}
                      />
                      <span>
                        Customer accepts Transit Insurance Contract,{' '}
                        <a href="/terms" target="_blank" rel="noopener noreferrer" className="inline-link-btn">
                          Terms &amp; Conditions
                        </a>{' '}
                        &amp;{' '}
                        <a href="/privacy" target="_blank" rel="noopener noreferrer" className="inline-link-btn">
                          Privacy Policy
                        </a>{' '}
                        *
                      </span>
                    </label>
                    {selectedPlanObj && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setShowContractModal(true)}
                      >
                        <DocumentIcon size={13} /> Read Policy Contract
                      </button>
                    )}
                  </div>
                </div>
                <div className="field full">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500 }}>
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      style={{ width: 'auto' }}
                    />
                    {t(lang, 'consent_label')}
                  </label>
                </div>
              </div>

              {liveQuote && (
                <div className="quote-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div className="kv-label">{t(lang, 'live_quote')}</div>
                      <div className="quote-total mono">TZS {fmtTzs(liveQuote.total_premium_tzs)}</div>
                      <div className="muted">{liveQuote.excess_terms}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="pill">{liveQuote.product_code}</span>{' '}
                      <span className="pill">{liveQuote.plan_code}</span>{' '}
                      <span className={`risk-badge ${liveQuote.risk_class}`}>{liveQuote.risk_class}</span>
                      <div className="muted mono" style={{ marginTop: 4 }}>
                        Base {fmtPct(liveQuote.base_rate)}
                        {liveQuote.loading_rate > 0 ? ` + Loadings ${fmtPct(liveQuote.loading_rate)}` : ''}
                      </div>
                    </div>
                  </div>
                  {liveQuote.referral_flags.length > 0 && (
                    <div className="muted" style={{ marginTop: 6, color: 'var(--warn-text)' }}>
                      Referral flags: {liveQuote.referral_flags.join(', ')}
                    </div>
                  )}
                </div>
              )}

              <div className="actions" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-outline" type="button" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </button>
                <button className="btn btn-primary" type="submit" disabled={submitting}>
                  {submitting ? '...' : t(lang, 'calc_submit')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tariff Guide Modal */}
      {showTariffModal && tariff && (
        <div className="modal-backdrop" onClick={() => setShowTariffModal(false)}>
          <div className="modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>
                {t(lang, 'tariff_guide')} ({tariff.version_code})
              </h2>
              <button className="icon-close-btn" onClick={() => setShowTariffModal(false)}>
                <XIcon />
              </button>
            </div>
            <div className="kv-row">
              <span className="kv-label">LPA · Local Parcel</span>
              <span className="kv-val mono">{fmtPct(tariff.product_rates.LPA)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">IPA · International Parcel</span>
              <span className="kv-val mono">{fmtPct(tariff.product_rates.IPA)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">LCG · Local Cargo</span>
              <span className="kv-val mono">{fmtPct(tariff.product_rates.LCG)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">ICG · International Cargo</span>
              <span className="kv-val mono">{fmtPct(tariff.product_rates.ICG)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">FCG · Fragile Cargo Base</span>
              <span className="kv-val mono">{fmtPct(tariff.product_rates.FCG)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Fragile Goods Risk Loading</span>
              <span className="kv-val mono">+{fmtPct(tariff.fragile_loading ?? 0.01)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Electronics Risk Loading</span>
              <span className="kv-val mono">+{fmtPct(tariff.electronics_loading ?? 0.005)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Minimum Premium</span>
              <span className="kv-val mono">TZS {fmtTzs(tariff.min_premium_tzs)}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">Daily Sender Accumulation Limit</span>
              <span className="kv-val mono">TZS {fmtTzs(tariff.daily_accumulation_limit_tzs ?? 15000000)}</span>
            </div>
          </div>
        </div>
      )}

      {showContractModal && selectedPlanObj && (
        <ContractModal
          lang={lang}
          plan={selectedPlanObj}
          contractVersion={contractVersion}
          senderName={senderName}
          receiverName={receiverName}
          origin={origin}
          destination={destination}
          onAccept={() => setContractAccepted(true)}
          onClose={() => setShowContractModal(false)}
        />
      )}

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
          onCompleted={() => loadData()}
          onClose={() => setQrModal(null)}
        />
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
