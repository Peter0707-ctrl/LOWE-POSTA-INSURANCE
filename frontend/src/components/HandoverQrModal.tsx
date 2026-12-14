import React, { useEffect, useState } from 'react'
import { api, HandoverSummaryOut } from '../api/client'
import { CameraIcon, CheckCircleIcon, DownloadIcon, ShieldIcon, XIcon } from './Icons'
import { useNotify } from './NotificationProvider'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
  shipmentId: number
  trackingId: string
  insuranceRef: string
  expectedReceiver?: string
  handover: HandoverSummaryOut
  onOpenCustomerPage: (token: string) => void
  onCompleted: () => void
  onClose: () => void
}

export const HandoverQrModal: React.FC<Props> = ({
  lang,
  shipmentId,
  trackingId,
  insuranceRef,
  expectedReceiver = '',
  handover,
  onOpenCustomerPage,
  onCompleted,
  onClose,
}) => {
  const { notifySuccess, notifyError } = useNotify()
  const [mode, setMode] = useState<'qr' | 'assisted'>('qr')
  const [remaining, setRemaining] = useState('')

  // Assisted Counter Handover (for customers without a smartphone)
  const [otpInput, setOtpInput] = useState(handover.otp_code)
  const [receiverName, setReceiverName] = useState(expectedReceiver)
  const [receiverIdNo, setReceiverIdNo] = useState('')
  const [condition, setCondition] = useState<'GOOD' | 'ISSUE'>('GOOD')
  const [lossType, setLossType] = useState<'Damaged' | 'Short delivery' | 'Lost' | 'Delayed'>('Damaged')
  const [notes, setNotes] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [doneMsg, setDoneMsg] = useState<string | null>(null)

  const isSw = lang === 'sw'

  useEffect(() => {
    const update = () => {
      const diffMs = new Date(handover.expires_at).getTime() - Date.now()
      if (diffMs <= 0) {
        setRemaining(isSw ? 'Imekwisha muda' : 'Expired')
        return
      }
      const mins = Math.floor(diffMs / 60000)
      const secs = Math.floor((diffMs % 60000) / 1000)
      setRemaining(`${mins}m ${String(secs).padStart(2, '0')}s`)
    }
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [handover.expires_at, isSw])

  const handleAssistedSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (condition === 'ISSUE' && photos.length === 0) {
      notifyError(
        isSw
          ? 'Pakia angalau picha moja ya mzigo ulioharibika kabla ya kuwasilisha dai.'
          : 'Please attach at least one photo of the damaged/missing parcel.',
        { title: isSw ? 'Picha ya Ushahidi Inahitajika' : 'Photo Evidence Required' }
      )
      return
    }
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('otp_code', otpInput.trim())
      fd.append('condition', condition)
      fd.append('receiver_name', receiverName.trim())
      fd.append('receiver_id_number', receiverIdNo.trim())
      fd.append('loss_type', lossType)
      if (notes.trim()) fd.append('notes', notes.trim())
      photos.forEach((f) => fd.append('photos', f))

      const res = await api.assistedCounterHandover(shipmentId, fd)
      const summaryMsg = res.claim_no
        ? isSw
          ? `Tatizo limerekodiwa (POSTA Assisted). Dai ${res.claim_no} limefunguliwa otomatiki pamoja na picha ${res.photos_saved}.`
          : `Dispute recorded (POSTA Assisted). Claim ${res.claim_no} auto-opened with ${res.photos_saved} photo(s).`
        : isSw
        ? 'Mzigo umethibitishwa kuwa salama (Makabidhiano ya POSTA Assisted yamekamilika).'
        : 'Parcel confirmed in GOOD condition (POSTA Assisted Handover complete).'
      setDoneMsg(summaryMsg)
      notifySuccess(summaryMsg, {
        title: res.claim_no
          ? isSw
            ? 'Dai Limefunguliwa'
            : 'Claim Auto-Opened'
          : isSw
          ? 'Makabidhiano Yamekamilika'
          : 'Handover Completed',
        refCode: res.claim_no || trackingId,
      })
      onCompleted()
    } catch (e2) {
      notifyError(e2, { title: isSw ? 'Makabidhiano Yameshindikana' : 'Handover Failed' })
    } finally {
      setBusy(false)
    }
  }

  const handleDownloadLabel = async () => {
    try {
      await api.downloadParcelLabel(shipmentId, trackingId)
      notifySuccess(
        isSw
          ? `Sticker ya mzigo ${trackingId} imepakuliwa tayari kwa kuchapishwa.`
          : `Parcel QR sticker for ${trackingId} downloaded and ready to print.`,
        { title: isSw ? 'Sticker Imepakuliwa' : 'Parcel Label Downloaded', refCode: trackingId }
      )
    } catch (e2) {
      notifyError(e2, { title: isSw ? 'Imeshindwa Kupakua Sticker' : 'Label Download Failed' })
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldIcon size={18} />
            <h2>{isSw ? 'Makabidhiano ya Mzigo (POSTA Counter)' : 'Parcel Pickup Handover'}</h2>
          </div>
          <button className="icon-close-btn" onClick={onClose}>
            <XIcon />
          </button>
        </div>

        <div className="muted mono" style={{ marginBottom: 14 }}>
          {trackingId} · {insuranceRef} · {isSw ? 'Muda uliobaki:' : 'Expires in:'} <strong>{remaining}</strong>
        </div>

        {/* Mode Switch: Smartphone Scan vs POSTA Assisted (No Smartphone) */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'qr' ? 'btn-primary' : 'btn-outline'}`}
            style={{ flex: 1 }}
            onClick={() => setMode('qr')}
          >
            {isSw ? '1. Mteja ana Smartphone (Scan QR)' : '1. Smartphone Scan (QR)'}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'assisted' ? 'btn-secondary' : 'btn-outline'}`}
            style={{ flex: 1 }}
            onClick={() => setMode('assisted')}
          >
            {isSw ? '2. Hana Smartphone (POSTA Assisted)' : '2. No Smartphone (POSTA Assisted)'}
          </button>
        </div>

        {mode === 'qr' ? (
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                background: 'var(--surface-alt)',
                borderRadius: 14,
                padding: 16,
                display: 'inline-block',
                marginBottom: 12,
              }}
            >
              <img
                src={handover.qr_image_url}
                alt="Handover Verification QR"
                style={{ width: 196, height: 196, display: 'block' }}
              />
            </div>

            <div className="kv-label">
              {isSw ? 'Namba ya Siri ya Mteja (6-Digit OTP)' : 'One-Time 6-Digit Pickup Code'}
            </div>
            <div
              className="mono"
              style={{ fontSize: 30, fontWeight: 700, letterSpacing: 6, color: 'var(--primary)', margin: '4px 0 10px' }}
            >
              {handover.otp_code}
            </div>

            <p className="smallprint" style={{ textAlign: 'left' }}>
              {isSw
                ? 'Mteja mwenye smartphone anascan QR iliyobandikwa kwenye parcel/cargo au hii hapa, anaingiza 6-digit code, na kuthibitisha kabla hajaondoka POSTA.'
                : 'Customer scans the QR printed on the parcel/cargo sticker (or above), enters the 6-digit OTP, and approves condition or files a photo-backed claim before leaving POSTA.'}
            </p>

            <div className="actions" style={{ justifyContent: 'center' }}>
              <button className="btn btn-primary btn-sm" onClick={() => onOpenCustomerPage(handover.token)}>
                {isSw ? 'Fungua Simu ya Mteja (Demo)' : 'Open Customer View'}
              </button>
              <button className="btn btn-secondary btn-sm" onClick={handleDownloadLabel}>
                <DownloadIcon size={13} /> {isSw ? 'Chapisha Sticker ya Mzigo' : 'Print Parcel Label'}
              </button>
            </div>
          </div>
        ) : doneMsg ? (
          <div className="notice-ok">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <CheckCircleIcon size={18} /> {doneMsg}
            </div>
            <div className="actions">
              <button className="btn btn-primary btn-sm" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAssistedSubmit}>
            <div className="notice" style={{ fontSize: 12 }}>
              {isSw
                ? 'Kwa mteja asiye na smartphone: thibitisha kitambulisho chake (NIDA/Kura/Leseni), tumia 6-digit OTP hii na msaidie kukamilisha ukaguzi hapa kaunta.'
                : 'For customers without a smartphone: verify customer ID (NIDA/Voter/Passport), confirm the 6-digit OTP, and complete handover on their behalf (logged as POSTA_ASSISTED).'}
            </div>

            <div className="form-grid" style={{ marginBottom: 12 }}>
              <div className="field">
                <label>6-Digit Pickup OTP *</label>
                <input value={otpInput} onChange={(e) => setOtpInput(e.target.value)} maxLength={6} required />
              </div>
              <div className="field">
                <label>{isSw ? 'Namba ya Kitambulisho (NIDA/ID) *' : 'Customer ID / NIDA No. *'}</label>
                <input
                  value={receiverIdNo}
                  onChange={(e) => setReceiverIdNo(e.target.value)}
                  placeholder="e.g. 19920415-11102-00001-21"
                  required
                />
              </div>
              <div className="field full">
                <label>{isSw ? 'Jina Kamili la Mpokeaji *' : 'Receiver Full Name *'}</label>
                <input value={receiverName} onChange={(e) => setReceiverName(e.target.value)} required />
              </div>
            </div>

            <div className="field" style={{ marginBottom: 12 }}>
              <label>{isSw ? 'Hali ya Mzigo Kaunta *' : 'Inspected Parcel Condition *'}</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${condition === 'GOOD' ? 'btn-primary' : 'btn-outline'}`}
                  style={{ flex: 1 }}
                  onClick={() => setCondition('GOOD')}
                >
                  {isSw ? 'Mzigo Uko Sawa' : 'Good Condition'}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${condition === 'ISSUE' ? 'btn-secondary' : 'btn-outline'}`}
                  style={{ flex: 1 }}
                  onClick={() => setCondition('ISSUE')}
                >
                  {isSw ? 'Umeharibika / Umepungua' : 'Damaged / Short'}
                </button>
              </div>
            </div>

            {condition === 'ISSUE' && (
              <div className="field" style={{ marginBottom: 10 }}>
                <label>Issue Type *</label>
                <select
                  value={lossType}
                  onChange={(e) =>
                    setLossType(e.target.value as 'Damaged' | 'Short delivery' | 'Lost' | 'Delayed')
                  }
                >
                  <option value="Damaged">Damaged / Broken</option>
                  <option value="Short delivery">Short Delivery</option>
                  <option value="Lost">Lost Contents</option>
                  <option value="Delayed">Delayed</option>
                </select>
              </div>
            )}

            <div className="field" style={{ marginBottom: 10 }}>
              <label>
                {condition === 'ISSUE' ? 'Damage Photo Evidence (Required) *' : 'Handover Photo (Optional)'}
              </label>
              <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', width: '100%' }}>
                <CameraIcon size={14} />{' '}
                {photos.length > 0 ? `${photos.length} photo(s) selected` : 'Upload Counter Photo(s)'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => setPhotos(Array.from(e.target.files || []))}
                />
              </label>
            </div>

            <div className="field">
              <label>Counter Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Customer inspected parcel at counter..."
              />
            </div>

            <div className="actions" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-outline" type="button" onClick={onClose}>
                Cancel
              </button>
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {busy
                  ? '...'
                  : condition === 'GOOD'
                  ? 'Complete Assisted Sign-Off'
                  : 'Submit Photo & Open Claim'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
