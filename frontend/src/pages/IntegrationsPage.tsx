import React, { useEffect, useState } from 'react'
import { api, NotificationOut, PolicyOut, ShipmentDetail } from '../api/client'
import { PlusIcon, ShieldIcon, XIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
}

export const IntegrationsPage: React.FC<Props> = ({ lang }) => {
  const { notifySuccess, notifyError } = useNotify()
  const [subtab, setSubtab] = useState<'sms' | 'webhook' | 'tiramis'>('sms')
  const [notifs, setNotifs] = useState<NotificationOut[]>([])
  const [shipments, setShipments] = useState<ShipmentDetail[]>([])
  const [policies, setPolicies] = useState<PolicyOut[]>([])
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof api.getIntegrationsOverview>> | null>(null)

  // Test SMS Modal
  const [showSmsModal, setShowSmsModal] = useState(false)
  const [smsPhone, setSmsPhone] = useState('+255712000111')
  const [smsName, setSmsName] = useState('Amina Juma')
  const [smsChannel, setSmsChannel] = useState<'SMS' | 'WHATSAPP'>('SMS')
  const [smsBody, setSmsBody] = useState('POSTA x LOWE: Your parcel is ready for pickup. Use 6-digit OTP at counter.')

  // Webhook Simulator
  const [whTracking, setWhTracking] = useState('')
  const [whEvent, setWhEvent] = useState('IN_TRANSIT')
  const [whLocation, setWhLocation] = useState('Dodoma Sorting Hub')
  const [whNotes, setWhNotes] = useState('Parcel scanned at transit hub')
  const [lastSig, setLastSig] = useState<string | null>(null)

  // TIRAMIS Preview
  const [selectedPolicyNo, setSelectedPolicyNo] = useState('')
  const [tiramisJson, setTiramisJson] = useState<Record<string, unknown> | null>(null)

  const isSw = lang === 'sw'

  const loadAll = async () => {
    try {
      const [nList, sList, pList, ov] = await Promise.all([
        api.listNotifications(),
        api.listShipments(),
        api.listPolicies(),
        api.getIntegrationsOverview(),
      ])
      setNotifs(nList)
      setShipments(sList)
      setPolicies(pList)
      setOverview(ov)
      if (!whTracking && sList.length > 0) setWhTracking(sList[0].posta_tracking_id)
      if (!selectedPolicyNo && pList.length > 0) setSelectedPolicyNo(pList[0].policy_no)
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kupakia Taarifa' : 'Could Not Load Integrations' })
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const handleSendTestSms = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api.sendTestNotification({
        recipient_phone: smsPhone,
        recipient_name: smsName,
        channel: smsChannel,
        message_body: smsBody,
      })
      notifySuccess(
        isSw
          ? `Ujumbe wa majaribio wa ${smsChannel} umewekwa kwenye foleni kwenda ${smsPhone}.`
          : `Preview ${smsChannel} message queued for ${smsPhone}.`,
        { title: isSw ? 'Ujumbe Umeandaliwa' : 'Notification Queued', refCode: smsPhone }
      )
      setShowSmsModal(false)
      await loadAll()
    } catch (err) {
      notifyError(err, { title: isSw ? 'Ujumbe Umeshindwa Kutumwa' : 'Could Not Queue Message' })
    }
  }

  const handleSimulateWebhook = async (e: React.FormEvent) => {
    e.preventDefault()
    setLastSig(null)
    try {
      const res = await api.simulateWebhook({
        tracking_id: whTracking,
        event_type: whEvent,
        location: whLocation,
        notes: whNotes,
      })
      setLastSig(res.hmac_signature)
      notifySuccess(
        isSw
          ? `Webhook ya HMAC imefika kwenye mzigo ${res.shipment_ref} (Hali: ${res.delivery_status}).`
          : `Signed HMAC webhook delivered to ${res.shipment_ref} (Delivery Status: ${res.delivery_status}).`,
        { title: isSw ? 'Webhook Imepokelewa' : 'Webhook Delivered', refCode: res.shipment_ref }
      )
      await loadAll()
    } catch (err) {
      notifyError(err, { title: isSw ? 'Webhook Imeshindikana' : 'Webhook Delivery Failed' })
    }
  }

  const handleLoadTiramis = async (pNo: string) => {
    if (!pNo) return
    try {
      const res = await api.getTiramisPreview(pNo)
      setTiramisJson(res)
      notifySuccess(
        isSw
          ? `Muundo wa TIRAMIS Cover-Note kwa sera ${pNo} umetengenezwa.`
          : `TIRAMIS Cover-Note JSON generated for policy ${pNo}.`,
        { title: isSw ? 'TIRAMIS Preview Tayari' : 'TIRAMIS Preview Ready', refCode: pNo }
      )
    } catch (err) {
      notifyError(err, { title: isSw ? 'Imeshindwa Kupakia TIRAMIS' : 'TIRAMIS Preview Failed' })
    }
  }

  return (
    <div>
      <div className="toolbar-row">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className={`btn btn-sm ${subtab === 'sms' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubtab('sms')}
          >
            {isSw ? 'SMS / WhatsApp Outbox' : 'SMS / WhatsApp Outbox'} ({notifs.length})
          </button>
          <button
            className={`btn btn-sm ${subtab === 'webhook' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubtab('webhook')}
          >
            POSTA Webhook Simulator
          </button>
          <button
            className={`btn btn-sm ${subtab === 'tiramis' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSubtab('tiramis')}
          >
            TIRAMIS &amp; Gateway Readiness
          </button>
        </div>

        {subtab === 'sms' && (
          <button className="btn btn-secondary btn-sm" onClick={() => setShowSmsModal(true)}>
            <PlusIcon size={14} /> Test SMS / WhatsApp
          </button>
        )}
      </div>

      {/* TAB 1: SMS / WHATSAPP OUTBOX */}
      {subtab === 'sms' && (
        <div className="card">
          <h2>SMS &amp; WhatsApp Notification Outbox (Feature-Phone Ready)</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Automatically logs every booking confirmation, Policy Certificate alert, 6-digit Pickup OTP, and Claim
            receipt. Pre-wired for Beem Africa / NextSMS / Africa&apos;s Talking activation post-award.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time (UTC)</th>
                  <th>Channel &amp; Event</th>
                  <th>Recipient</th>
                  <th>Message Body</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {notifs.map((n) => (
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
                {notifs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      No notifications dispatched yet. Register a shipment or generate a Pickup OTP to see SMS logs.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: POSTA WEBHOOK SIMULATOR */}
      {subtab === 'webhook' && (
        <div className="two-col-equal">
          <div className="card">
            <h2>POSTA ICT Signed Webhook Simulator</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Demonstrates how POSTA&apos;s courier system pushes signed HMAC-SHA256 transit milestones directly into
              LIPCAMS.
            </p>
            <form onSubmit={handleSimulateWebhook}>
              <div className="field" style={{ marginBottom: 12 }}>
                <label>Target Parcel (Tracking ID) *</label>
                <select value={whTracking} onChange={(e) => setWhTracking(e.target.value)} required>
                  {shipments.map((s) => (
                    <option key={s.id} value={s.posta_tracking_id}>
                      {s.posta_tracking_id} · {s.origin} → {s.destination} ({s.delivery_status})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-grid" style={{ marginBottom: 12 }}>
                <div className="field">
                  <label>Tracking Event *</label>
                  <select value={whEvent} onChange={(e) => setWhEvent(e.target.value)}>
                    <option value="IN_TRANSIT">IN_TRANSIT</option>
                    <option value="ARRIVED_HUB">ARRIVED_HUB</option>
                    <option value="CUSTOMS_CLEARED">CUSTOMS_CLEARED</option>
                    <option value="OUT_FOR_DELIVERY">OUT_FOR_DELIVERY</option>
                    <option value="ARRIVED_BRANCH">ARRIVED_BRANCH</option>
                  </select>
                </div>
                <div className="field">
                  <label>Hub / Branch Location *</label>
                  <input value={whLocation} onChange={(e) => setWhLocation(e.target.value)} required />
                </div>
              </div>
              <div className="field">
                <label>Event Notes</label>
                <input value={whNotes} onChange={(e) => setWhNotes(e.target.value)} />
              </div>
              <div className="actions">
                <button className="btn btn-primary" type="submit">
                  <ShieldIcon size={14} /> Dispatch Signed Webhook
                </button>
              </div>
            </form>

            {lastSig && (
              <div className="notice" style={{ marginTop: 14, marginBottom: 0, wordBreak: 'break-all' }}>
                <strong>X-Posta-Signature:</strong> <span className="mono">{lastSig}</span>
              </div>
            )}
          </div>

          <div className="card">
            <h2>POSTA API Client Credentials</h2>
            {overview?.posta_api_clients.map((cl) => (
              <div key={cl.client_name}>
                <div className="kv-row">
                  <span className="kv-label">Client Name</span>
                  <span className="kv-val mono">{cl.client_name}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">API Key Prefix</span>
                  <span className="kv-val mono">{cl.key_prefix}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Webhook Endpoint</span>
                  <span className="kv-val mono">{cl.webhook_endpoint}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Signature Header</span>
                  <span className="kv-val mono">{cl.webhook_signature_header}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Swagger Docs</span>
                  <a href="http://127.0.0.1:8000/docs" target="_blank" rel="noreferrer" className="kv-val mono">
                    /docs (OpenAPI 3)
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: TIRAMIS & GATEWAYS */}
      {subtab === 'tiramis' && (
        <div className="two-col-equal">
          <div className="card">
            <h2>TIRA / TIRAMIS Cover-Note Preview</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Structured Tanzania Insurance Regulatory Authority (TIRAMIS) cover-note JSON payload ready for live
              regulatory credentials post-award.
            </p>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <select
                value={selectedPolicyNo}
                onChange={(e) => setSelectedPolicyNo(e.target.value)}
                style={{ flex: 1 }}
              >
                {policies.map((p) => (
                  <option key={p.id} value={p.policy_no}>
                    {p.policy_no} · {p.posta_tracking_id} ({p.status})
                  </option>
                ))}
              </select>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => handleLoadTiramis(selectedPolicyNo)}
                disabled={!selectedPolicyNo}
              >
                Preview JSON
              </button>
            </div>
            {tiramisJson && (
              <pre
                className="mono"
                style={{
                  background: 'var(--surface-alt)',
                  padding: 14,
                  borderRadius: 10,
                  fontSize: 11.5,
                  overflowX: 'auto',
                  margin: 0,
                  color: 'var(--primary)',
                }}
              >
                {JSON.stringify(tiramisJson, null, 2)}
              </pre>
            )}
          </div>

          <div className="card">
            <h2>Payment &amp; SMS Gateway Adapters</h2>
            <h3 style={{ fontSize: 13.5, marginBottom: 8 }}>Payment Adapters</h3>
            {overview?.payment_adapters.map((a) => (
              <div key={a.code} className="kv-row">
                <div>
                  <strong>{a.display_name}</strong>
                  <div className="muted">{a.description}</div>
                </div>
                <span className={`pill ${a.mode === 'active' ? 'Approved' : 'Referred'}`}>{a.mode}</span>
              </div>
            ))}
            <h3 style={{ fontSize: 13.5, marginTop: 16, marginBottom: 8 }}>SMS / WhatsApp Adapters</h3>
            {overview?.sms_adapters.map((s) => (
              <div key={s.code} className="kv-row">
                <div>
                  <strong>{s.name}</strong>
                  <div className="muted">{s.description}</div>
                </div>
                <span className="pill Referred">{s.mode}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Test SMS Modal */}
      {showSmsModal && (
        <div className="modal-backdrop" onClick={() => setShowSmsModal(false)}>
          <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Send Preview SMS / WhatsApp</h2>
              <button className="icon-close-btn" onClick={() => setShowSmsModal(false)}>
                <XIcon />
              </button>
            </div>
            <form onSubmit={handleSendTestSms}>
              <div className="form-grid" style={{ marginBottom: 12 }}>
                <div className="field">
                  <label>Recipient Phone *</label>
                  <input value={smsPhone} onChange={(e) => setSmsPhone(e.target.value)} required />
                </div>
                <div className="field">
                  <label>Channel *</label>
                  <select
                    value={smsChannel}
                    onChange={(e) => setSmsChannel(e.target.value as 'SMS' | 'WHATSAPP')}
                  >
                    <option value="SMS">SMS</option>
                    <option value="WHATSAPP">WhatsApp</option>
                  </select>
                </div>
                <div className="field full">
                  <label>Recipient Name *</label>
                  <input value={smsName} onChange={(e) => setSmsName(e.target.value)} required />
                </div>
                <div className="field full">
                  <label>Message *</label>
                  <textarea value={smsBody} onChange={(e) => setSmsBody(e.target.value)} required />
                </div>
              </div>
              <div className="actions" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-outline" type="button" onClick={() => setShowSmsModal(false)}>
                  Cancel
                </button>
                <button className="btn btn-primary" type="submit">
                  Queue Preview
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
