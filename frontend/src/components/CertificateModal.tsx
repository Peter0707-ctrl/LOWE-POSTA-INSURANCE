import React from 'react'
import { api, fmtTzs, PolicyOut, ShipmentDetail } from '../api/client'
import { DownloadIcon, PrintIcon, ShieldIcon } from './Icons'
import { useNotify } from './NotificationProvider'
import { Lang, t } from '../i18n/translations'

interface Props {
  policy: PolicyOut
  shipment?: ShipmentDetail | null
  lang: Lang
  onClose: () => void
}

export const CertificateModal: React.FC<Props> = ({ policy, shipment, lang, onClose }) => {
  const { notifySuccess, notifyError } = useNotify()

  const handlePdf = async () => {
    try {
      await api.downloadPdf(policy.policy_no)
      notifySuccess(
        lang === 'sw'
          ? `Cheti cha bima ${policy.policy_no} kimepakuliwa.`
          : `Certificate PDF ${policy.policy_no} has been downloaded.`,
        { title: lang === 'sw' ? 'Cheti Kimepakuliwa' : 'Certificate Downloaded', refCode: policy.policy_no }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakua PDF' : 'Download Failed' })
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="certificate-sheet">
          <div className="cert-banner">
            <div>
              <div className="brand-wordmark" style={{ fontSize: 19 }}>
                LÖWE INSURANCE AGENCY
              </div>
              <div className="brand-sub">LIPCAMS · PARCEL &amp; CARGO INSURANCE CERTIFICATE</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="mono" style={{ fontWeight: 700, fontSize: 14 }}>
                {policy.policy_no}
              </div>
              <span className={`pill ${policy.status}`} style={{ marginTop: 4 }}>
                {policy.status}
              </span>
            </div>
          </div>

          <div className="kv-row">
            <span className="kv-label">Principal Insurer</span>
            <span className="kv-val">{policy.insurer_name}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Insurance Reference</span>
            <span className="kv-val mono">{policy.insurance_ref}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">POSTA Tracking ID</span>
            <span className="kv-val mono">{policy.posta_tracking_id}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Product Code</span>
            <span className="kv-val mono">{policy.product_code}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Insured / Sender</span>
            <span className="kv-val">{policy.insured_name}</span>
          </div>
          {shipment && (
            <>
              <div className="kv-row">
                <span className="kv-label">Coverage Plan &amp; Contract</span>
                <span className="kv-val mono">
                  {shipment.plan_code} · {shipment.contract_version}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Consignee / Receiver</span>
                <span className="kv-val">{shipment.receiver_name}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Route &amp; Commodity</span>
                <span className="kv-val">
                  {shipment.origin} → {shipment.destination} ({shipment.commodity})
                </span>
              </div>
            </>
          )}
          <div className="kv-row">
            <span className="kv-label">Sum Insured / Declared Value</span>
            <span className="kv-val mono">TZS {fmtTzs(policy.insured_value_tzs)}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Liability Limit</span>
            <span className="kv-val mono">TZS {fmtTzs(policy.liability_limit_tzs)}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Period of Cover</span>
            <span className="kv-val mono">
              {policy.cover_start.slice(0, 10)} to {policy.cover_end.slice(0, 10)}
            </span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Excess / Deductible</span>
            <span className="kv-val">{policy.excess_terms}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Wording Version</span>
            <span className="kv-val mono">{policy.wording_version}</span>
          </div>
          <div className="kv-row">
            <span className="kv-label">Verification Token</span>
            <span className="kv-val mono">{policy.verification_token.slice(0, 16).toUpperCase()}</span>
          </div>

          <p className="smallprint">
            <ShieldIcon size={13} /> This certificate was issued only after authorized underwriting approval and
            reconciled premium confirmation. Scan the QR code on the downloaded PDF or visit{' '}
            <span className="mono">/verify/{policy.policy_no}</span> to verify status.
          </p>
        </div>

        <div className="actions" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-primary" onClick={handlePdf}>
            <DownloadIcon /> {t(lang, 'download_pdf')}
          </button>
          <button className="btn btn-secondary" onClick={() => window.print()}>
            <PrintIcon /> {t(lang, 'print_view')}
          </button>
          <button className="btn btn-outline" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
