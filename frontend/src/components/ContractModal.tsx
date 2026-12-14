import React from 'react'
import { CoveragePlanOut, fmtPct } from '../api/client'
import { ShieldIcon, XIcon } from './Icons'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
  plan: CoveragePlanOut
  contractVersion: string
  senderName?: string
  receiverName?: string
  origin?: string
  destination?: string
  onAccept?: () => void
  onClose: () => void
}

export const ContractModal: React.FC<Props> = ({
  lang,
  plan,
  contractVersion,
  senderName,
  receiverName,
  origin,
  destination,
  onAccept,
  onClose,
}) => {
  const isSw = lang === 'sw'
  const perils = isSw ? plan.covered_perils_sw : plan.covered_perils_en
  const exclusions = isSw ? plan.exclusions_sw : plan.exclusions_en

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldIcon size={18} />
            <h2>
              {isSw
                ? 'Mkataba wa Bima ya Usafirishaji & Masharti'
                : 'Transit Insurance Contract & Policy Terms'}
            </h2>
          </div>
          <button className="icon-close-btn" onClick={onClose}>
            <XIcon />
          </button>
        </div>

        <div className="notice" style={{ marginBottom: 14 }}>
          <strong>{isSw ? plan.name_sw : plan.name_en}</strong> ({plan.code}) ·{' '}
          <span className="mono">{contractVersion}</span> ·{' '}
          {plan.rate_adjustment > 0 ? `+${fmtPct(plan.rate_adjustment)}` : isSw ? 'Kiwango cha msingi' : 'Base tariff'}
        </div>

        <div className="kv-row">
          <span className="kv-label">{isSw ? 'Pande za Mkataba' : 'Contracting Parties'}</span>
          <span className="kv-val">
            {senderName || (isSw ? 'Mtumaji' : 'Insured Sender')} → {receiverName || (isSw ? 'Mpokeaji' : 'Consignee')}
          </span>
        </div>
        <div className="kv-row">
          <span className="kv-label">{isSw ? 'Msafirishaji & Wakala' : 'Courier & Agency'}</span>
          <span className="kv-val">POSTA Tanzania × LÖWE Insurance Agency</span>
        </div>
        {(origin || destination) && (
          <div className="kv-row">
            <span className="kv-label">{isSw ? 'Njia ya Usafirishaji' : 'Insured Route'}</span>
            <span className="kv-val">
              {origin || '—'} → {destination || '—'}
            </span>
          </div>
        )}
        <div className="kv-row">
          <span className="kv-label">{isSw ? 'Kiasi cha Excess / Deductible' : 'Excess / Deductible'}</span>
          <span className="kv-val mono">{plan.excess_terms}</span>
        </div>

        <h3 style={{ fontSize: 14.5, marginTop: 16, marginBottom: 8 }}>
          {isSw ? '1. Hatari Zinazolindwa (Covered Perils)' : '1. Covered Perils'}
        </h3>
        <ul style={{ margin: '0 0 14px', paddingLeft: 20, color: 'var(--ink-soft)', fontSize: 13 }}>
          {perils.map((item) => (
            <li key={item} style={{ marginBottom: 4 }}>
              {item}
            </li>
          ))}
        </ul>

        <h3 style={{ fontSize: 14.5, marginBottom: 8 }}>
          {isSw ? '2. Visivyolindwa (Key Exclusions)' : '2. Key Exclusions'}
        </h3>
        <ul style={{ margin: '0 0 14px', paddingLeft: 20, color: 'var(--ink-soft)', fontSize: 13 }}>
          {exclusions.map((item) => (
            <li key={item} style={{ marginBottom: 4 }}>
              {item}
            </li>
          ))}
        </ul>

        <h3 style={{ fontSize: 14.5, marginBottom: 8 }}>
          {isSw
            ? '3. Wajibu wa Mteja & Ukaguzi wa QR/OTP Kabla ya Kuondoka POSTA'
            : '3. Customer Obligations & Counter QR/OTP Inspection'}
        </h3>
        <p className="muted" style={{ marginTop: 0, lineHeight: 1.6 }}>
          {isSw
            ? 'Mtumaji anathibitisha thamani halisi na ufungashaji salama uliopigwa picha kabla ya kuondoka POSTA. Mzigo ukifika, mpokeaji lazima ascan QR Code na kuingiza namba ya siri inayo-expire (OTP) akiwa kaunta ya POSTA kuthibitisha kuwa mzigo uko salama (kufunga bima ya safari) au kuripoti uharibifu mara moja kwa picha ili dai lifunguliwe otomatiki.'
            : 'The sender affirms truthful declared value and proper packaging documented via pre-dispatch photos at POSTA origin. Upon arrival, the receiver must scan the expiring Handover QR and enter the one-time 6-digit OTP at the POSTA counter before departing—either confirming Good Condition (concluding transit liability) or immediately filing a photo-backed claim.'}
        </p>

        <div className="actions" style={{ justifyContent: 'flex-end' }}>
          <button className="btn btn-outline" type="button" onClick={onClose}>
            {isSw ? 'Funga' : 'Close'}
          </button>
          {onAccept && (
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                onAccept()
                onClose()
              }}
            >
              {isSw ? 'Kubali Mkataba & Endelea' : 'Accept Contract & Continue'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
