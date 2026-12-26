import React, { useEffect, useState } from 'react'
import { api, PublicHandoverInfo } from '../api/client'
import { CameraIcon, CheckCircleIcon, ShieldIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
  token: string
  trackingId?: string
  onBack?: () => void
}

export const CustomerHandoverPage: React.FC<Props> = ({ lang, token, trackingId, onBack }) => {
  const { notifySuccess, notifyError } = useNotify()
  const [info, setInfo] = useState<PublicHandoverInfo | null>(null)
  const [loading, setLoading] = useState(true)

  const [otpCode, setOtpCode] = useState('')
  const [receiverName, setReceiverName] = useState('')
  const [condition, setCondition] = useState<'GOOD' | 'ISSUE'>('GOOD')
  const [lossType, setLossType] = useState<'Damaged' | 'Short delivery' | 'Lost' | 'Delayed'>('Damaged')
  const [notes, setNotes] = useState('')
  const [websiteHp, setWebsiteHp] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<{
    status: string
    delivery_status: string
    claim_no?: string | null
    photos_saved: number
  } | null>(null)

  const isSw = lang === 'sw'

  const loadInfo = () => {
    setLoading(true)
    const loader = trackingId
      ? api.getPublicHandoverByTracking(trackingId)
      : api.getPublicHandover(token)
    loader
      .then((data) => {
        setInfo(data)
      })
      .catch((err) =>
        notifyError(err, { title: isSw ? 'Imeshindwa Kupakia Mzigo' : 'Could Not Load Handover' })
      )
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadInfo()
  }, [token, trackingId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (condition === 'ISSUE' && files.length === 0) {
      notifyError(
        isSw
          ? 'Tafadhali piga au pakia angalau picha moja ya mzigo ulioharibika kabla ya kuondoka POSTA.'
          : 'Please capture or upload at least one photo of the damaged/short parcel before leaving POSTA.',
        { title: isSw ? 'Picha ya Ushahidi Inahitajika' : 'Photo Evidence Required' }
      )
      return
    }
    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('otp_code', otpCode.trim())
      fd.append('condition', condition)
      fd.append('receiver_name', receiverName.trim())
      fd.append('loss_type', lossType)
      if (notes.trim()) fd.append('notes', notes.trim())
      if (websiteHp) fd.append('website_hp', websiteHp)
      files.forEach((f) => fd.append('photos', f))

      const activeToken = info?.token || token
      const res = await api.confirmPublicHandover(activeToken, fd)
      setResult(res)
      notifySuccess(
        res.claim_no
          ? isSw
            ? `Taarifa ya uharibifu imepokelewa na dai ${res.claim_no} limefunguliwa otomatiki pamoja na picha ${res.photos_saved}.`
            : `Issue recorded and insurance claim ${res.claim_no} auto-opened with ${res.photos_saved} photo(s).`
          : isSw
          ? 'Asante! Mzigo umethibitishwa kuwa salama na bima ya usafirishaji imekamilika.'
          : 'Thank you! Parcel receipt confirmed in good condition and transit cover concluded.',
        {
          title: res.claim_no
            ? isSw
              ? 'Dai Limefunguliwa'
              : 'Claim Auto-Opened'
            : isSw
            ? 'Mzigo Umethibitishwa'
            : 'Delivery Confirmed',
          refCode: res.claim_no || info?.posta_tracking_id,
        }
      )
      setInfo((prev) =>
        prev
          ? {
              ...prev,
              status: res.status,
              delivery_status: res.delivery_status,
              claim_no: res.claim_no ?? prev.claim_no,
            }
          : prev
      )
    } catch (err) {
      notifyError(err, { title: isSw ? 'Uhakiki Umeshindikana' : 'Confirmation Failed' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: '16px 12px 32px' }}>
      <div className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldIcon size={20} />
            <h2>{isSw ? 'Uhakiki wa Kupokea Mzigo (POSTA Counter)' : 'Parcel Pickup Inspection & Sign-Off'}</h2>
          </div>
          {onBack && (
            <button className="btn btn-outline btn-sm" onClick={onBack}>
              {isSw ? 'Rudi' : 'Back'}
            </button>
          )}
        </div>

        {loading && <p className="muted">Loading shipment details...</p>}

        {info && (
          <>
            <div className="kv-row">
              <span className="kv-label">POSTA Tracking</span>
              <span className="kv-val mono">{info.posta_tracking_id}</span>
            </div>
            <div className="kv-row">
              <span className="kv-label">{isSw ? 'Njia & Bidhaa' : 'Route & Commodity'}</span>
              <span className="kv-val">
                {info.origin} → {info.destination} ({info.commodity})
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-label">{isSw ? 'Mpango wa Bima / Sera' : 'Coverage Plan / Policy'}</span>
              <span className="kv-val mono">
                {isSw ? info.plan_name_sw : info.plan_name_en}{' '}
                {info.policy_no ? `· ${info.policy_no}` : ''}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-label">{isSw ? 'Mpokeaji' : 'Expected Receiver'}</span>
              <span className="kv-val mono">{info.receiver_masked}</span>
            </div>

            {info.photos.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div className="kv-label" style={{ marginBottom: 6 }}>
                  {isSw ? 'Picha za Mzigo (Kabla ya Kusafirishwa / Ukaguzi)' : 'Parcel Condition Photos'}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {info.photos.map((p) => (
                    <a key={p.id} href={p.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
                      <img
                        src={p.url}
                        alt={p.filename}
                        style={{ width: 88, height: 88, objectFit: 'cover', borderRadius: 10 }}
                      />
                      <div className="muted mono" style={{ fontSize: 10, textAlign: 'center' }}>
                        {p.stage}
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {result || info.status === 'CONFIRMED_OK' || info.status === 'DISPUTED' ? (
              <div style={{ marginTop: 18 }}>
                {info.status === 'CONFIRMED_OK' || result?.status === 'CONFIRMED_OK' ? (
                  <div className="notice-ok">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                      <CheckCircleIcon size={18} />
                      {isSw
                        ? 'Imethibitishwa: Mzigo umepokelewa ukiwa salama!'
                        : 'Confirmed: Parcel received in good condition!'}
                    </div>
                    <div style={{ marginTop: 6 }}>
                      {isSw
                        ? 'Asante! Uthibitisho wako umehifadhiwa na bima ya usafirishaji imefungwa kihalali.'
                        : 'Thank you! Your sign-off is recorded and transit insurance liability is cleanly concluded.'}
                    </div>
                  </div>
                ) : (
                  <div className="notice-warn">
                    <strong>
                      {isSw
                        ? 'Taarifa ya Uharibifu / Dai Imesajiliwa Otomatiki!'
                        : 'Delivery Issue Recorded & Insurance Claim Auto-Opened!'}
                    </strong>
                    <div style={{ marginTop: 6 }}>
                      {isSw ? 'Namba ya Dai:' : 'Claim Number:'}{' '}
                      <strong className="mono">{result?.claim_no || info.claim_no}</strong>
                    </div>
                    <div className="muted" style={{ marginTop: 4 }}>
                      {isSw
                        ? 'Picha zako zimeambatanishwa moja kwa moja na kupelekwa LÖWE Claims & POSTA.'
                        : 'Your photographic evidence has been attached and routed immediately to LÖWE Claims & POSTA.'}
                    </div>
                  </div>
                )}
              </div>
            ) : info.status === 'AWAITING_PICKUP_CODE' ? (
              <div className="notice" style={{ marginTop: 16 }}>
                <strong>
                  {isSw
                    ? `Mzigo upo kwenye hatua: ${info.delivery_status}`
                    : `Current Parcel Status: ${info.delivery_status}`}
                </strong>
                <div style={{ marginTop: 6 }}>
                  {isSw
                    ? 'Mzigo ukifika kaunta ya POSTA ya mwisho, afisa wa POSTA atawasha 6-digit Pickup Code yako. Kama huna smartphone, afisa wa POSTA atakusaidia kumalizia hapo kaunta.'
                    : 'Once your parcel reaches the destination POSTA counter, the officer will activate your 6-digit Pickup Code so you can inspect and sign off here (or assist you at the counter if you do not have a smartphone).'}
                </div>
              </div>
            ) : info.expired || info.status !== 'ACTIVE' ? (
              <div className="notice-danger" style={{ marginTop: 16 }}>
                {isSw
                  ? 'Namba hii ya uhakiki imekwisha muda wake. Mwombe afisa wa POSTA atoe QR/Code mpya.'
                  : 'This pickup verification code has expired. Please ask the POSTA counter officer to generate a fresh QR/code.'}
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ marginTop: 18 }}>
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
                <div className="form-grid" style={{ marginBottom: 14 }}>
                  <div className="field">
                    <label>{isSw ? 'Namba ya Siri (6-Digit OTP) *' : '6-Digit Verification Code *'}</label>
                    <input
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="e.g. 482910"
                      maxLength={6}
                      required
                    />
                  </div>
                  <div className="field">
                    <label>{isSw ? 'Jina Lako Kamili *' : 'Your Full Name *'}</label>
                    <input
                      value={receiverName}
                      onChange={(e) => setReceiverName(e.target.value)}
                      placeholder={isSw ? 'Jina la mpokeaji' : 'Receiver full name'}
                      required
                    />
                  </div>
                </div>

                <div className="field" style={{ marginBottom: 14 }}>
                  <label>{isSw ? 'Hali ya Mzigo (Kagua kabla ya kuondoka POSTA) *' : 'Parcel Condition at Counter *'}</label>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
                    <button
                      type="button"
                      className={`btn ${condition === 'GOOD' ? 'btn-primary' : 'btn-outline'}`}
                      style={{ flex: 1 }}
                      onClick={() => setCondition('GOOD')}
                    >
                      {isSw ? 'Mzigo Uko Sawa (Approve)' : 'Good Condition (Approve)'}
                    </button>
                    <button
                      type="button"
                      className={`btn ${condition === 'ISSUE' ? 'btn-secondary' : 'btn-outline'}`}
                      style={{ flex: 1 }}
                      onClick={() => setCondition('ISSUE')}
                    >
                      {isSw ? 'Umeharibika / Umepungua (Report)' : 'Damaged / Short (Report Issue)'}
                    </button>
                  </div>
                </div>

                {condition === 'ISSUE' && (
                  <div className="field" style={{ marginBottom: 12 }}>
                    <label>{isSw ? 'Aina ya Tatizo *' : 'Issue Type *'}</label>
                    <select
                      value={lossType}
                      onChange={(e) =>
                        setLossType(e.target.value as 'Damaged' | 'Short delivery' | 'Lost' | 'Delayed')
                      }
                    >
                      <option value="Damaged">Damaged / Broken</option>
                      <option value="Short delivery">Short Delivery / Missing Items</option>
                      <option value="Lost">Lost Contents</option>
                      <option value="Delayed">Severe Transit Delay</option>
                    </select>
                  </div>
                )}

                <div className="field" style={{ marginBottom: 12 }}>
                  <label>
                    {condition === 'ISSUE'
                      ? isSw
                        ? 'Picha za Ushahidi (LAZIMA) *'
                        : 'Photo Evidence from Counter (REQUIRED) *'
                      : isSw
                      ? 'Picha ya Mzigo (Si lazima)'
                      : 'Arrival Photo (Optional)'}
                  </label>
                  <label className="btn btn-outline" style={{ cursor: 'pointer', width: '100%' }}>
                    <CameraIcon size={15} />{' '}
                    {files.length > 0
                      ? `${files.length} photo(s) selected`
                      : isSw
                      ? 'Piga / Chagua Picha kwenye Simu'
                      : 'Take / Upload Photo(s)'}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      multiple
                      style={{ display: 'none' }}
                      onChange={(e) => setFiles(Array.from(e.target.files || []))}
                    />
                  </label>
                </div>

                <div className="field">
                  <label>{isSw ? 'Maelezo ya Ziada' : 'Condition Notes'}</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      condition === 'ISSUE'
                        ? isSw
                          ? 'Eleza uharibifu au kilichopungua...'
                          : 'Describe damage, broken seal, or missing items...'
                        : isSw
                        ? 'Mfano: Kifurushi kimefika salama na lakiri ipo sawa'
                        : 'e.g. Box intact, seal unbroken'
                    }
                  />
                </div>

                <div className="actions">
                  <button
                    className={`btn ${condition === 'GOOD' ? 'btn-primary' : 'btn-secondary'}`}
                    type="submit"
                    disabled={submitting}
                    style={{ width: '100%' }}
                  >
                    {submitting
                      ? '...'
                      : condition === 'GOOD'
                      ? isSw
                        ? 'Thibitisha & Saini Kupokea Mzigo'
                        : 'Confirm Good Condition & Sign Off'
                      : isSw
                      ? 'Wasilisha Picha & Fungua Dai la Bima'
                      : 'Submit Photos & Open Insurance Claim'}
                  </button>
                </div>
                <p className="smallprint" style={{ textAlign: 'center', marginTop: 10 }}>
                  {isSw ? 'Kwa kuthibitisha au kuwasilisha dai, unakubaliana na ' : 'By confirming or submitting a claim, you agree to our '}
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
            )}
          </>
        )}
      </div>
    </div>
  )
}
