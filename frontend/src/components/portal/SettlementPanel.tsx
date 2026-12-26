import React from 'react'
import { fmtTzs, SettlementReport } from '../../api/client'
import { DownloadIcon, PrintIcon } from '../Icons'

interface Props {
  settlement: SettlementReport | null
  isSw?: boolean
  fromDate: string
  toDate: string
  onFromDateChange: (val: string) => void
  onToDateChange: (val: string) => void
  onFilter: () => void
  onDownloadCsv: () => void
  onDownloadPdf: () => void
  canEditSplit: boolean
  reservePct: string
  lowePct: string
  postaPct: string
  onReservePctChange: (val: string) => void
  onLowePctChange: (val: string) => void
  onPostaPctChange: (val: string) => void
  onSaveSplit: (e: React.FormEvent) => void
  variant?: 'embedded' | 'workspace'
}

export const SettlementPanel: React.FC<Props> = ({
  settlement,
  isSw = false,
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  onFilter,
  onDownloadCsv,
  onDownloadPdf,
  canEditSplit,
  reservePct,
  lowePct,
  postaPct,
  onReservePctChange,
  onLowePctChange,
  onPostaPctChange,
  onSaveSplit,
  variant = 'workspace',
}) => {
  if (!settlement) {
    return null
  }

  if (variant === 'embedded') {
    return (
      <div className="card section">
        <div className="card-header">
          <h2>Premium Allocation &amp; Settlement Statement (LÖWE × POSTA)</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="date"
              style={{ width: 145 }}
              value={fromDate}
              onChange={(e) => onFromDateChange(e.target.value)}
            />
            <input
              type="date"
              style={{ width: 145 }}
              value={toDate}
              onChange={(e) => onToDateChange(e.target.value)}
            />
            <button className="btn btn-outline btn-sm" onClick={onFilter}>
              Filter
            </button>
            <button className="btn btn-secondary btn-sm" onClick={onDownloadCsv}>
              <DownloadIcon size={13} /> Settlement CSV
            </button>
            <button className="btn btn-primary btn-sm" onClick={onDownloadPdf}>
              <DownloadIcon size={13} /> Statement PDF
            </button>
          </div>
        </div>

        <div className="kpi-grid" style={{ marginBottom: 14 }}>
          <div className="kpi-card" style={{ background: 'var(--surface-alt)', boxShadow: 'none' }}>
            <div className="kpi-label">LÖWE Claims Reserve ({settlement.split_config.claims_reserve_pct}%)</div>
            <div className="kpi-num" style={{ fontSize: 21 }}>
              TZS {fmtTzs(settlement.summary.claims_reserve_total_tzs)}
            </div>
          </div>
          <div className="kpi-card" style={{ background: 'var(--surface-alt)', boxShadow: 'none' }}>
            <div className="kpi-label">LÖWE Operations ({settlement.split_config.lowe_share_pct}%)</div>
            <div className="kpi-num" style={{ fontSize: 21 }}>
              TZS {fmtTzs(settlement.summary.lowe_commission_tzs)}
            </div>
          </div>
          <div className="kpi-card" style={{ background: 'var(--surface-alt)', boxShadow: 'none' }}>
            <div className="kpi-label">POSTA Partner Share ({settlement.split_config.posta_share_pct}%)</div>
            <div className="kpi-num" style={{ fontSize: 21 }}>
              TZS {fmtTzs(settlement.summary.posta_distribution_share_tzs)}
            </div>
          </div>
          <div className="kpi-card" style={{ background: 'var(--surface-alt)', boxShadow: 'none' }}>
            <div className="kpi-label">Taxes &amp; Levies</div>
            <div className="kpi-num" style={{ fontSize: 21 }}>
              TZS {fmtTzs(settlement.summary.total_taxes_levies_tzs)}
            </div>
          </div>
        </div>

        {canEditSplit && (
          <form
            onSubmit={onSaveSplit}
            style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 14 }}
          >
            <div className="field" style={{ width: 140 }}>
              <label>LÖWE Reserve (%)</label>
              <input type="number" step="0.5" value={reservePct} onChange={(e) => onReservePctChange(e.target.value)} />
            </div>
            <div className="field" style={{ width: 130 }}>
              <label>LÖWE Ops (%)</label>
              <input type="number" step="0.5" value={lowePct} onChange={(e) => onLowePctChange(e.target.value)} />
            </div>
            <div className="field" style={{ width: 120 }}>
              <label>POSTA (%)</label>
              <input type="number" step="0.5" value={postaPct} onChange={(e) => onPostaPctChange(e.target.value)} />
            </div>
            <button className="btn btn-outline btn-sm" type="submit">
              Update Allocation
            </button>
          </form>
        )}
      </div>
    )
  }

  return (
    <div>
      <div className="toolbar-row">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="date" style={{ width: 150 }} value={fromDate} onChange={(e) => onFromDateChange(e.target.value)} />
          <input type="date" style={{ width: 150 }} value={toDate} onChange={(e) => onToDateChange(e.target.value)} />
          <button className="btn btn-outline btn-sm" onClick={onFilter}>
            {isSw ? 'Chuja Tarehe' : 'Filter Range'}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary btn-sm" onClick={onDownloadCsv}>
            <DownloadIcon size={13} /> Settlement CSV
          </button>
          <button className="btn btn-primary btn-sm" onClick={onDownloadPdf}>
            <DownloadIcon size={13} /> Statement PDF
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => window.print()}>
            <PrintIcon size={13} /> {isSw ? 'Chapisha' : 'Print'}
          </button>
        </div>
      </div>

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
          <form onSubmit={onSaveSplit} style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="field" style={{ width: 165 }}>
              <label>LÖWE Claims Reserve (%)</label>
              <input type="number" step="0.5" value={reservePct} onChange={(e) => onReservePctChange(e.target.value)} required />
            </div>
            <div className="field" style={{ width: 155 }}>
              <label>LÖWE Operations (%)</label>
              <input type="number" step="0.5" value={lowePct} onChange={(e) => onLowePctChange(e.target.value)} required />
            </div>
            <div className="field" style={{ width: 140 }}>
              <label>POSTA Share (%)</label>
              <input type="number" step="0.5" value={postaPct} onChange={(e) => onPostaPctChange(e.target.value)} required />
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
    </div>
  )
}
