import React, { useEffect, useState } from 'react'
import { api, PublicTrackOut } from '../api/client'
import { PackageIcon, SearchIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
  initialTrackingId?: string
  onBack?: () => void
}

export const PublicTrackPage: React.FC<Props> = ({ lang, initialTrackingId = '', onBack }) => {
  const { notifySuccess, notifyError } = useNotify()
  const [trackingId, setTrackingId] = useState(initialTrackingId)
  const [result, setResult] = useState<PublicTrackOut | null>(null)
  const [loading, setLoading] = useState(false)
  const isSw = lang === 'sw'

  const runSearch = async (code: string) => {
    const clean = code.trim()
    if (!clean) return
    setLoading(true)
    setResult(null)
    try {
      const data = await api.publicTrackParcel(clean)
      setResult(data)
      notifySuccess(
        isSw
          ? `Mzigo ${data.posta_tracking_id} umepatikana — hali ya sasa: ${data.delivery_status}.`
          : `Parcel ${data.posta_tracking_id} located — current status: ${data.delivery_status}.`,
        { title: isSw ? 'Mzigo Umepatikana' : 'Parcel Located', refCode: data.posta_tracking_id }
      )
    } catch (err) {
      notifyError(err, { title: isSw ? 'Mzigo Haujapatikana' : 'Tracking Not Found' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (initialTrackingId) runSearch(initialTrackingId)
  }, [initialTrackingId])

  const steps = isSw
    ? ['Imesajiliwa', 'Safarini', 'Imefika POSTA', 'Imekabidhiwa']
    : ['Booked', 'In Transit', 'Arrived POSTA', 'Completed']

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', padding: '16px 12px 32px' }}>
      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <PackageIcon size={20} />
            <h2>{isSw ? 'Fuatilia Mzigo & Hali ya Bima' : 'Track Insured Parcel & Transit Status'}</h2>
          </div>
          {onBack && (
            <button className="btn btn-outline btn-sm" onClick={onBack}>
              {isSw ? 'Rudi' : 'Back'}
            </button>
          )}
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          {isSw
            ? 'Ingiza namba yako ya ufuatiliaji ya POSTA kuona safari ya mzigo na hali ya cheti cha bima (bila kufichua taarifa binafsi).'
            : 'Enter your POSTA tracking number to check live parcel transit progress and insurance cover status.'}
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            runSearch(trackingId)
          }}
          style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}
        >
          <input
            style={{ flex: 1, minWidth: 220 }}
            value={trackingId}
            onChange={(e) => setTrackingId(e.target.value)}
            placeholder="e.g. TZP2026001045 or LOWE-POSTA-LPA-..."
            required
          />
          <button className="btn btn-primary" type="submit" disabled={loading}>
            <SearchIcon /> {loading ? '...' : isSw ? 'Fuatilia' : 'Track Parcel'}
          </button>
        </form>

        {result && (
          <div>
            {/* 4-Step Progress Bar */}
            <div className="track-steps" style={{ marginBottom: 18 }}>
              {steps.map((label, idx) => {
                const stepNum = idx + 1
                const done = result.progress_step >= stepNum
                const disputed = stepNum === 4 && result.delivery_status === 'DELIVERY_DISPUTED'
                return (
                  <div key={label} className={`track-step ${done ? 'done' : ''} ${disputed ? 'disputed' : ''}`}>
                    <div className="track-dot">{stepNum}</div>
                    <div className="track-step-label">{disputed ? (isSw ? 'Dai Limefunguliwa' : 'Disputed') : label}</div>
                  </div>
                )
              })}
            </div>

            <div className="kv-row">
              <span className="kv-label">POSTA Tracking / Insurance Ref</span>
              <span className="kv-val mono">
                {result.posta_tracking_id} · {result.insurance_ref}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-label">{isSw ? 'Njia & Bidhaa' : 'Route & Commodity'}</span>
              <span className="kv-val">
                {result.origin} → {result.destination} ({result.commodity})
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-label">{isSw ? 'Mpango wa Bima / Sera' : 'Coverage Plan / Policy'}</span>
              <span className="kv-val mono">
                {isSw ? result.plan_name_sw : result.plan_name_en} ·{' '}
                {result.policy_no ? `${result.policy_no} (${result.policy_status})` : result.underwriting_status}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-label">{isSw ? 'Mtumaji / Mpokeaji' : 'Sender / Receiver (Masked)'}</span>
              <span className="kv-val mono">
                {result.sender_masked} → {result.receiver_masked}
              </span>
            </div>

            <h3 style={{ fontSize: 14.5, marginTop: 18, marginBottom: 8 }}>
              {isSw ? 'Historia ya Safari ya Mzigo' : 'Transit Timeline'}
            </h3>
            {result.events.map((ev, i) => (
              <div key={i} className="kv-row">
                <div>
                  <strong className="mono">{ev.event_type}</strong>
                  <div className="muted">
                    {ev.location || '—'} · {ev.notes || ''}
                  </div>
                </div>
                <span className="muted mono">{ev.event_timestamp.slice(0, 16).replace('T', ' ')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
