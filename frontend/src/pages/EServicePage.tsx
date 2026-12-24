import React, { useEffect, useState } from 'react'
import { api, PolicyVerificationOut, PublicHandoverInfo, PublicTrackOut } from '../api/client'
import { CameraIcon, CheckCircleIcon, PackageIcon, SearchIcon, ShieldIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { Lang } from '../i18n/translations'
import { TermsPage } from './TermsPage'
import { PrivacyPolicyPage } from './PrivacyPolicyPage'

type EServiceTab = 'claim' | 'track' | 'verify' | 'terms' | 'privacy'

interface Props {
  lang: Lang
  initialToken?: string
  initialTab?: EServiceTab
  onBack?: () => void
}

export const EServicePage: React.FC<Props> = ({
  lang,
  initialToken = '',
  initialTab,
  onBack,
}) => {
  const { notifySuccess, notifyError } = useNotify()
  const isSw = lang === 'sw'

  const [tab, setTab] = useState<EServiceTab>(
    initialTab || (initialToken ? 'claim' : 'claim')
  )

  // Claim / Handover Verification state
  const [claimLookup, setClaimLookup] = useState(initialToken)
  const [handoverInfo, setHandoverInfo] = useState<PublicHandoverInfo | null>(null)
  const [loadingClaim, setLoadingClaim] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [receiverName, setReceiverName] = useState('')
  const [condition, setCondition] = useState<'GOOD' | 'ISSUE'>('GOOD')
  const [lossType, setLossType] = useState<'Damaged' | 'Short delivery' | 'Lost' | 'Delayed'>('Damaged')
  const [notes, setNotes] = useState('')
  const [photos, setPhotos] = useState<File[]>([])
  const [submittingClaim, setSubmittingClaim] = useState(false)
  const [websiteHp, setWebsiteHp] = useState('')
  const [claimDoneMsg, setClaimDoneMsg] = useState<string | null>(null)

  // Track state
  const [trackInput, setTrackInput] = useState('')
  const [trackResult, setTrackResult] = useState<PublicTrackOut | null>(null)
  const [trackNotFound, setTrackNotFound] = useState<string | null>(null)
  const [loadingTrack, setLoadingTrack] = useState(false)

  // Verify Policy state
  const [policyInput, setPolicyInput] = useState('')
  const [policyResult, setPolicyResult] = useState<PolicyVerificationOut | null>(null)
  const [loadingPolicy, setLoadingPolicy] = useState(false)

  const runClaimLookup = async (code: string) => {
    const clean = code.trim()
    if (!clean) return
    setLoadingClaim(true)
    setHandoverInfo(null)
    setClaimDoneMsg(null)
    try {
      const info = await api.eserviceLookup(clean)
      setHandoverInfo(info)
    } catch (err) {
      notifyError(err, {
        title: isSw ? 'Taarifa Haijapatikana' : 'Shipment Not Found',
      })
    } finally {
      setLoadingClaim(false)
    }
  }

  useEffect(() => {
    if (initialToken) {
      setTab('claim')
      setClaimLookup(initialToken)
      runClaimLookup(initialToken)
    }
  }, [initialToken])

  const handleConfirmHandover = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!handoverInfo || !handoverInfo.token) {
      notifyError(
        isSw
          ? 'Tafadhali tumia kiungo au msimbo wa SMS uliotumiwa wakati wa kukabidhiwa mzigo.'
          : 'Please open the verification link sent to your phone via SMS when your shipment was handed over.',
        { title: isSw ? 'Kiungo cha SMS Kinahitajika' : 'SMS Link Required' }
      )
      return
    }
    if (condition === 'ISSUE' && photos.length === 0) {
      notifyError(
        isSw
          ? 'Tafadhali ambatisha angalau picha moja ya ushahidi wa uharibifu au upungufu.'
          : 'Please attach at least one photo showing the damage or shortage.',
        { title: isSw ? 'Picha ya Ushahidi Inahitajika' : 'Photo Evidence Required' }
      )
      return
    }

    setSubmittingClaim(true)
    try {
      const fd = new FormData()
      fd.append('otp_code', otpCode.trim())
      fd.append('condition', condition)
      fd.append('receiver_name', receiverName.trim())
      fd.append('loss_type', lossType)
      if (notes.trim()) fd.append('notes', notes.trim())
      if (websiteHp) fd.append('website_hp', websiteHp)
      photos.forEach((f) => fd.append('photos', f))

      const res = await api.confirmPublicHandover(handoverInfo.token, fd)
      const doneText = res.claim_no
        ? isSw
          ? `Asante! Ripoti yako imepokelewa na dai namba ${res.claim_no} limefunguliwa. Timu yetu itawasiliana nawe hivi karibuni.`
          : `Thank you! Your report has been received and claim ${res.claim_no} has been opened. Our team will contact you shortly.`
        : isSw
        ? 'Asante! Umethibitisha kupokea mzigo wako ukiwa salama.'
        : 'Thank you! You have confirmed receiving your shipment in good condition.'

      setClaimDoneMsg(doneText)
      notifySuccess(doneText, {
        title: res.claim_no
          ? isSw
            ? 'Dai Limefunguliwa'
            : 'Claim Submitted'
          : isSw
          ? 'Imethibitishwa'
          : 'Receipt Confirmed',
        refCode: res.claim_no || handoverInfo.posta_tracking_id,
      })
      const refreshed = await api.eserviceLookup(handoverInfo.token).catch(() => null)
      if (refreshed) setHandoverInfo(refreshed)
    } catch (err) {
      notifyError(err, {
        title: isSw ? 'Uthibitisho Haukukamilika' : 'Could Not Complete Request',
      })
    } finally {
      setSubmittingClaim(false)
    }
  }

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!trackInput.trim()) return
    setLoadingTrack(true)
    setTrackResult(null)
    setTrackNotFound(null)
    try {
      const res = await api.publicTrackParcel(trackInput.trim())
      setTrackResult(res)
    } catch (err) {
      setTrackNotFound(
        isSw
          ? 'Hakuna mzigo uliosajiliwa unaolingana na namba hiyo. Hakikisha namba ya POSTA Tracking, Insurance Ref, au Namba ya Cheti.'
          : 'No registered insured parcel matched that reference. Please check the POSTA Tracking ID, Insurance Ref, or Policy Number.'
      )
      notifyError(err, {
        title: isSw ? 'Mzigo Haujapatikana' : 'Tracking Not Found',
      })
    } finally {
      setLoadingTrack(false)
    }
  }

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!policyInput.trim()) return
    setLoadingPolicy(true)
    setPolicyResult(null)
    try {
      const res = await api.verifyPolicyPublic(policyInput.trim())
      setPolicyResult(res)
    } catch (err) {
      notifyError(err, {
        title: isSw ? 'Cheti Hakikupatikana' : 'Certificate Not Found',
      })
    } finally {
      setLoadingPolicy(false)
    }
  }

  if (tab === 'terms' || tab === 'privacy') {
    return (
      <div>
        <div style={{ maxWidth: 880, margin: '18px auto 0', padding: '0 16px' }}>
          <div className="eservice-tabs">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setTab('claim')}>
              {isSw ? 'Thibitisha / Dai' : 'Verify / Claim'}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setTab('track')}>
              {isSw ? 'Fuatilia Mzigo' : 'Track Shipment'}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setTab('verify')}>
              {isSw ? 'Hakiki Cheti' : 'Verify Policy'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'terms' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setTab('terms')}
            >
              {isSw ? 'Vigezo & Masharti' : 'Terms & Conditions'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'privacy' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setTab('privacy')}
            >
              {isSw ? 'Sera ya Faragha' : 'Privacy Policy'}
            </button>
          </div>
        </div>
        {tab === 'terms' ? (
          <TermsPage lang={lang} onBack={onBack} onOpenPrivacy={() => setTab('privacy')} />
        ) : (
          <PrivacyPolicyPage lang={lang} onBack={onBack} onOpenTerms={() => setTab('terms')} />
        )}
      </div>
    )
  }

  return (
    <div className="auth-shell" style={{ alignItems: 'flex-start' }}>
      <div style={{ width: '100%', maxWidth: 820 }}>
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-header" style={{ marginBottom: 10 }}>
            <div>
              <h2 style={{ marginBottom: 4 }}>
                {isSw ? 'LÖWE e-Service (Huduma za Wateja)' : 'LÖWE Customer e-Service'}
              </h2>
              <p className="muted" style={{ margin: 0 }}>
                {isSw
                  ? 'Thibitisha kupokea mzigo/barua, ripoti dai, fuatilia safari, au hakiki cheti chako cha bima.'
                  : 'Verify handover receipt, submit a claim from your SMS link, track shipments, or verify certificates.'}
              </p>
            </div>
            {onBack && (
              <button type="button" className="btn btn-outline btn-sm" onClick={onBack}>
                {isSw ? '← Mwanzo' : '← Home'}
              </button>
            )}
          </div>

          <div className="eservice-tabs">
            <button
              type="button"
              className={`btn btn-sm ${tab === 'claim' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setTab('claim')}
            >
              <CheckCircleIcon size={14} /> {isSw ? 'Thibitisha / Dai (SMS Link)' : 'Verify / Claim'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'track' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setTab('track')}
            >
              <PackageIcon size={14} /> {isSw ? 'Fuatilia Mzigo' : 'Track Shipment'}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'verify' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setTab('verify')}
            >
              <ShieldIcon size={14} /> {isSw ? 'Hakiki Cheti' : 'Verify Policy'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setTab('terms')}
            >
              {isSw ? 'Vigezo & Masharti' : 'Terms & Conditions'}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setTab('privacy')}
            >
              {isSw ? 'Sera ya Faragha' : 'Privacy Policy'}
            </button>
          </div>
        </div>

        {/* TAB 1: VERIFY HANDOVER / CLAIM LINK */}
        {tab === 'claim' && (
          <div className="card">
            <h3 style={{ marginBottom: 6 }}>
              {isSw
                ? 'Uthibitisho wa Kupokea & Kiungo cha Dai'
                : 'Handover Verification & Claim Link'}
            </h3>
            <p className="muted" style={{ marginTop: 0, marginBottom: 14 }}>
              {isSw
                ? 'Weka msimbo kutoka kwenye SMS uliyotumiwa au namba yako ya ufuatiliaji.'
                : 'Enter the verification code from your handover SMS or your tracking reference.'}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                runClaimLookup(claimLookup)
              }}
              style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}
            >
              <input
                style={{ flex: 1, minWidth: 200 }}
                value={claimLookup}
                onChange={(e) => setClaimLookup(e.target.value)}
                placeholder={isSw ? 'Mf. TZP2026001045 au msimbo wa SMS' : 'e.g. TZP2026001045 or SMS link code'}
                required
              />
              <button className="btn btn-primary" type="submit" disabled={loadingClaim}>
                <SearchIcon size={14} /> {loadingClaim ? '...' : isSw ? 'Tafuta' : 'Look Up'}
              </button>
            </form>

            {claimDoneMsg && (
              <div className="notice-ok" style={{ marginBottom: 14 }}>
                <CheckCircleIcon size={16} /> <strong>{claimDoneMsg}</strong>
              </div>
            )}

            {handoverInfo && (
              <div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Namba ya Mzigo' : 'Tracking Number'}</span>
                  <span className="kv-val mono">{handoverInfo.posta_tracking_id}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Njia' : 'Route'}</span>
                  <span className="kv-val">
                    {handoverInfo.origin} → {handoverInfo.destination}
                  </span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Hali ya Sasa' : 'Current Status'}</span>
                  <span className="kv-val">{handoverInfo.delivery_status}</span>
                </div>
                {handoverInfo.policy_no && (
                  <div className="kv-row">
                    <span className="kv-label">{isSw ? 'Namba ya Cheti' : 'Certificate No.'}</span>
                    <span className="kv-val mono">{handoverInfo.policy_no}</span>
                  </div>
                )}

                {handoverInfo.photos.length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <div className="kv-label" style={{ marginBottom: 8 }}>
                      {isSw ? 'Picha za Mzigo Zilizohifadhiwa' : 'Recorded Parcel Photos'}
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {handoverInfo.photos.map((p) => (
                        <a
                          key={p.id}
                          href={p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ display: 'block', borderRadius: 10, overflow: 'hidden', border: '1px solid var(--line)' }}
                        >
                          <img
                            src={p.url}
                            alt={p.caption || 'Shipment condition'}
                            style={{ width: 96, height: 96, objectFit: 'cover', display: 'block' }}
                          />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {handoverInfo.status === 'ACTIVE' && !handoverInfo.expired && handoverInfo.token ? (
                  <form onSubmit={handleConfirmHandover} style={{ marginTop: 18 }}>
                    <input
                      type="text"
                      className="hp-field"
                      tabIndex={-1}
                      autoComplete="off"
                      aria-hidden="true"
                      value={websiteHp}
                      onChange={(e) => setWebsiteHp(e.target.value)}
                    />
                    <div className="form-grid" style={{ marginBottom: 12 }}>
                      <div className="field">
                        <label>{isSw ? 'Msimbo wa Namba 6 (Kutoka SMS) *' : '6-Digit Code (From SMS) *'}</label>
                        <input
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          maxLength={6}
                          placeholder="e.g. 482910"
                          required
                        />
                      </div>
                      <div className="field">
                        <label>{isSw ? 'Jina Lako Kamili *' : 'Your Full Name *'}</label>
                        <input
                          value={receiverName}
                          onChange={(e) => setReceiverName(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="field" style={{ marginBottom: 12 }}>
                      <label>{isSw ? 'Hali ya Mzigo Uliochukua *' : 'Condition of Shipment Received *'}</label>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${condition === 'GOOD' ? 'btn-primary' : 'btn-outline'}`}
                          style={{ flex: 1 }}
                          onClick={() => setCondition('GOOD')}
                        >
                          {isSw ? 'Nimepokea Uko Salama' : 'Received in Good Condition'}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${condition === 'ISSUE' ? 'btn-secondary' : 'btn-outline'}`}
                          style={{ flex: 1 }}
                          onClick={() => setCondition('ISSUE')}
                        >
                          {isSw ? 'Kuna Tatizo / Fungua Dai' : 'Report Issue / Open Claim'}
                        </button>
                      </div>
                    </div>

                    {condition === 'ISSUE' && (
                      <>
                        <div className="field" style={{ marginBottom: 12 }}>
                          <label>{isSw ? 'Aina ya Tatizo *' : 'Issue Type *'}</label>
                          <select
                            value={lossType}
                            onChange={(e) =>
                              setLossType(e.target.value as 'Damaged' | 'Short delivery' | 'Lost' | 'Delayed')
                            }
                          >
                            <option value="Damaged">{isSw ? 'Umeharibika / Umevunjika' : 'Damaged / Broken'}</option>
                            <option value="Short delivery">{isSw ? 'Umepungua' : 'Short Delivery'}</option>
                            <option value="Lost">{isSw ? 'Umepotea' : 'Lost Contents'}</option>
                            <option value="Delayed">{isSw ? 'Umechelewa' : 'Delayed'}</option>
                          </select>
                        </div>
                        <div className="field" style={{ marginBottom: 12 }}>
                          <label>{isSw ? 'Picha za Ushahidi (Lazima) *' : 'Photo Evidence (Required) *'}</label>
                          <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', width: '100%' }}>
                            <CameraIcon size={14} />{' '}
                            {photos.length > 0
                              ? isSw
                                ? `Picha ${photos.length} zimechaguliwa`
                                : `${photos.length} photo(s) selected`
                              : isSw
                              ? 'Piga au Chagua Picha'
                              : 'Capture or Upload Photos'}
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              style={{ display: 'none' }}
                              onChange={(e) => setPhotos(Array.from(e.target.files || []))}
                            />
                          </label>
                        </div>
                      </>
                    )}

                    <div className="field" style={{ marginBottom: 14 }}>
                      <label>{isSw ? 'Maelezo ya Ziada' : 'Additional Notes'}</label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={isSw ? 'Andika maelezo mafupi...' : 'Optional notes about your parcel...'}
                      />
                    </div>

                    <button className="btn btn-primary" type="submit" disabled={submittingClaim} style={{ width: '100%' }}>
                      {submittingClaim
                        ? '...'
                        : condition === 'GOOD'
                        ? isSw
                          ? 'Thibitisha Mzigo Uko Salama'
                          : 'Confirm Good Condition'
                        : isSw
                        ? 'Wasilisha Ushahidi na Fungua Dai'
                        : 'Submit Evidence & Open Claim'}
                    </button>

                    <p className="smallprint" style={{ textAlign: 'center' }}>
                      {isSw
                        ? 'Kwa kuwasilisha, unakubaliana na '
                        : 'By submitting, you agree to the '}
                      <button
                        type="button"
                        className="inline-link-btn"
                        onClick={() => setTab('terms')}
                      >
                        {isSw ? 'Vigezo na Masharti' : 'Terms & Conditions'}
                      </button>
                      {isSw ? ' na ' : ' and '}
                      <button
                        type="button"
                        className="inline-link-btn"
                        onClick={() => setTab('privacy')}
                      >
                        {isSw ? 'Sera ya Faragha' : 'Privacy Policy'}
                      </button>
                      .
                    </p>
                  </form>
                ) : (
                  <div className="notice" style={{ marginTop: 14 }}>
                    {handoverInfo.claim_no
                      ? isSw
                        ? `Dai namba ${handoverInfo.claim_no} tayari limefunguliwa kwa mzigo huu.`
                        : `Claim ${handoverInfo.claim_no} has already been registered for this shipment.`
                      : handoverInfo.status === 'CONFIRMED_OK'
                      ? isSw
                        ? 'Mzigo huu tayari umethibitishwa kuwa ulipokelewa salama.'
                        : 'This shipment has already been confirmed received in good condition.'
                      : handoverInfo.expired
                      ? isSw
                        ? 'Kiungo hiki kimekwisha muda. Tafadhali wasiliana na tawi la POSTA.'
                        : 'This verification link has expired. Please contact your POSTA branch.'
                      : isSw
                      ? 'Hakuna kiungo hai cha uthibitisho kwa mzigo huu kwa sasa.'
                      : 'No active SMS verification link is currently available for this shipment.'}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TRACK PARCEL / LETTER */}
        {tab === 'track' && (
          <div className="card">
            <h3 style={{ marginBottom: 10 }}>
              {isSw ? 'Fuatilia Kifurushi, Mzigo au Barua' : 'Track Your Parcel, Cargo or Letter'}
            </h3>
            <form
              onSubmit={handleTrackSubmit}
              style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}
            >
              <input
                id="eservice-track-input"
                name="tracking_id"
                aria-label={isSw ? 'Namba ya Ufuatiliaji au Cheti' : 'Tracking ID or Policy Number'}
                style={{ flex: 1, minWidth: 200 }}
                value={trackInput}
                onChange={(e) => {
                  setTrackInput(e.target.value)
                  if (trackNotFound) setTrackNotFound(null)
                }}
                placeholder={
                  isSw
                    ? 'POSTA Tracking ID, Insurance Ref, au Namba ya Cheti'
                    : 'Enter POSTA Tracking ID, Insurance Ref, or Policy No.'
                }
                required
              />
              <button className="btn btn-primary" type="submit" disabled={loadingTrack}>
                <SearchIcon size={14} /> {loadingTrack ? '...' : isSw ? 'Angalia Hali' : 'Check Status'}
              </button>
            </form>

            {trackNotFound && !trackResult && (
              <div className="notice-warn" role="status" style={{ marginBottom: 12 }}>
                {trackNotFound}
              </div>
            )}

            {trackResult && (
              <div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Namba ya Ufuatiliaji' : 'Tracking ID'}</span>
                  <span className="kv-val mono">{trackResult.posta_tracking_id}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Njia' : 'Route'}</span>
                  <span className="kv-val">
                    {trackResult.origin} → {trackResult.destination}
                  </span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Hali ya Safari' : 'Delivery Status'}</span>
                  <span className="kv-val">{trackResult.delivery_status}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Hali ya Bima' : 'Policy Status'}</span>
                  <span className="kv-val">{trackResult.policy_status}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: VERIFY POLICY */}
        {tab === 'verify' && (
          <div className="card">
            <h3 style={{ marginBottom: 10 }}>
              {isSw ? 'Hakiki Cheti cha Bima' : 'Verify Policy Certificate'}
            </h3>
            <form
              onSubmit={handleVerifySubmit}
              style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}
            >
              <input
                style={{ flex: 1, minWidth: 200 }}
                value={policyInput}
                onChange={(e) => setPolicyInput(e.target.value)}
                placeholder="e.g. LIP-2026-000001"
                required
              />
              <button className="btn btn-primary" type="submit" disabled={loadingPolicy}>
                <ShieldIcon size={14} /> {loadingPolicy ? '...' : isSw ? 'Hakiki' : 'Verify'}
              </button>
            </form>

            {policyResult && (
              <div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Namba ya Cheti' : 'Certificate No.'}</span>
                  <span className="kv-val mono">{policyResult.policy_no}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Uhalali' : 'Validity'}</span>
                  <span className="kv-val">{policyResult.valid ? 'VALID / ACTIVE' : policyResult.status}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Mmiliki' : 'Insured'}</span>
                  <span className="kv-val">{policyResult.insured_masked}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">{isSw ? 'Mtoa Bima' : 'Insurer'}</span>
                  <span className="kv-val">{policyResult.insurer_name}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
