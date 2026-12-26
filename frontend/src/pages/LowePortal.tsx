import React, { useEffect, useState } from 'react'
import {
  api,
  AuditEventOut,
  AuthoritySummary,
  ClaimOut,
  fmtPct,
  fmtTzs,
  MakerCheckerOut,
  PaymentOut,
  PolicyOut,
  PortfolioAnalytics,
  ReportSummary,
  SettlementReport,
  ShipmentDetail,
  TariffOut,
  UserSummary,
} from '../api/client'
import { CertificateModal } from '../components/CertificateModal'
import { DocumentIcon, DownloadIcon, PlusIcon, PrintIcon, ShieldIcon, XIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { PaginationBar } from '../components/PaginationBar'
import { rbac } from '../config/rbac'
import { Lang, t } from '../i18n/translations'

export type LoweSection = 'underwriting' | 'payments' | 'claims' | 'admin' | 'audit'

interface Props {
  lang: Lang
  section: LoweSection
  user: UserSummary
  authority: AuthoritySummary | null
}

export const LowePortal: React.FC<Props> = ({ lang, section, user, authority }) => {
  const { notifySuccess, notifyError, confirmAction, promptInput } = useNotify()
  const [shipments, setShipments] = useState<ShipmentDetail[]>([])
  const [payments, setPayments] = useState<PaymentOut[]>([])
  const [adapters, setAdapters] = useState<{ code: string; display_name: string; mode: string }[]>([])
  const [policies, setPolicies] = useState<PolicyOut[]>([])
  const [claims, setClaims] = useState<ClaimOut[]>([])
  const [tariffs, setTariffs] = useState<TariffOut[]>([])
  const [authorityRules, setAuthorityRules] = useState<AuthoritySummary[]>([])
  const [mcQueue, setMcQueue] = useState<MakerCheckerOut[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditEventOut[]>([])
  const [auditPage, setAuditPage] = useState(1)
  const AUDIT_PAGE_SIZE = 20
  const [summary, setSummary] = useState<ReportSummary | null>(null)
  const [settlement, setSettlement] = useState<SettlementReport | null>(null)
  const [analytics, setAnalytics] = useState<PortfolioAnalytics | null>(null)
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [reservePct, setReservePct] = useState('70')
  const [lowePct, setLowePct] = useState('20')
  const [postaPct, setPostaPct] = useState('10')

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [statusFilter, setStatusFilter] = useState('')

  // Modals
  const [showPayModal, setShowPayModal] = useState(false)
  const [showClaimModal, setShowClaimModal] = useState(false)
  const [showTariffModal, setShowTariffModal] = useState(false)
  const [showAuthorityModal, setShowAuthorityModal] = useState(false)

  // Authority Maker Proposal form
  const [authRole, setAuthRole] = useState('underwriter')
  const [authVersion, setAuthVersion] = useState('DUA-2026-V2')
  const [authMaxVal, setAuthMaxVal] = useState('8000000')
  const [authRiskD, setAuthRiskD] = useState(false)
  const [authReason, setAuthReason] = useState('')

  // Underwriting form
  const [reasonCode, setReasonCode] = useState('STANDARD_ACCEPTANCE')
  const [reasonNotes, setReasonNotes] = useState('')

  // Payment form
  const [payShipmentId, setPayShipmentId] = useState('')
  const [payPayer, setPayPayer] = useState('')
  const [payAdapter, setPayAdapter] = useState('posta_settlement')
  const [payTxId, setPayTxId] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [payNotes, setPayNotes] = useState('')

  // Claims form & assessment
  const [newClaimRef, setNewClaimRef] = useState('')
  const [newClaimType, setNewClaimType] = useState<'Lost' | 'Damaged' | 'Delayed' | 'Short delivery'>('Damaged')
  const [newClaimDesc, setNewClaimDesc] = useState('')
  const [editClaimId, setEditClaimId] = useState<number | null>(null)
  const [claimStatus, setClaimStatus] = useState('Under Assessment')
  const [claimReserve, setClaimReserve] = useState('0')
  const [claimApproved, setClaimApproved] = useState('')
  const [claimNotes, setClaimNotes] = useState('')

  // Tariff Maker form
  const [tCode, setTCode] = useState('TARIFF-2026-V2-TIRA')
  const [tName, setTName] = useState('LÖWE Official Tariff Schedule v2')
  const [tMinPrem, setTMinPrem] = useState('5000')
  const [tVat, setTVat] = useState('18')
  const [tLevy, setTLevy] = useState('1')
  const [tStamp, setTStamp] = useState('500')
  const [tLpa, setTLpa] = useState('1.00')
  const [tIpa, setTIpa] = useState('1.50')
  const [tLcg, setTLcg] = useState('0.80')
  const [tIcg, setTIcg] = useState('1.20')
  const [tReason, setTReason] = useState('')

  const [certModal, setCertModal] = useState<{ policy: PolicyOut; shipment?: ShipmentDetail | null } | null>(null)

  const canViewMc = [
    'lowe_admin',
    'super_admin',
    'sys_admin',
    'senior_underwriter',
    'finance',
    'auditor',
    'underwriter',
  ].includes(user.role)
  const canViewAudit = rbac.canViewAudit(user.role)
  const canViewSettlement = [
    'finance',
    'posta_admin',
    'lowe_admin',
    'auditor',
    'super_admin',
    'sys_admin',
  ].includes(user.role)

  const loadAll = async () => {
    try {
      const [sList, pList, adList, polList, cList, sum, tList, authList, mcList, audList, anData, stData] =
        await Promise.all([
          api.listShipments(),
          api.listPayments(),
          api.listPaymentAdapters(),
          api.listPolicies(),
          api.listClaims(),
          api.getSummary(),
          api.listTariffs(),
          api.listAuthorityRules(),
          canViewMc ? api.listMakerChecker().catch(() => []) : Promise.resolve<MakerCheckerOut[]>([]),
          canViewAudit ? api.listAudit().catch(() => []) : Promise.resolve<AuditEventOut[]>([]),
          api.getAnalytics().catch(() => null),
          canViewSettlement
            ? api.getSettlement(fromDate || undefined, toDate || undefined).catch(() => null)
            : Promise.resolve<SettlementReport | null>(null),
        ])
      setShipments(sList)
      setPayments(pList)
      setAdapters(adList)
      setPolicies(polList)
      setClaims(cList)
      setSummary(sum)
      setTariffs(tList)
      setAuthorityRules(authList)
      setMcQueue(mcList)
      setAuditLogs(audList)
      setAnalytics(anData)
      setSettlement(stData)
      if (stData) {
        setReservePct(String(stData.split_config.claims_reserve_pct))
        setLowePct(String(stData.split_config.lowe_share_pct))
        setPostaPct(String(stData.split_config.posta_share_pct))
      }
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakia Taarifa' : 'Could Not Load Data' })
    }
  }

  useEffect(() => {
    loadAll()
  }, [user.username])

  const selectedShipment = shipments.find((s) => s.id === selectedId) || null

  const handleDecision = async (decision: 'Approved' | 'Declined' | 'Referred') => {
    if (!selectedShipment) return
    try {
      const updated = await api.recordDecision(selectedShipment.id, {
        decision,
        reason_code: reasonCode || decision.toUpperCase(),
        reason_notes: reasonNotes || undefined,
      })
      notifySuccess(
        lang === 'sw'
          ? `Uamuzi wa underwriting '${updated.status}' umehifadhiwa kwa mzigo ${updated.insurance_ref}.`
          : `Underwriting decision '${updated.status}' recorded for ${updated.insurance_ref}.`,
        { title: lang === 'sw' ? 'Uamuzi Umehifadhiwa' : 'Decision Recorded', refCode: updated.insurance_ref }
      )
      setReasonNotes('')
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Uamuzi Umeshindikana' : 'Decision Not Permitted' })
    }
  }

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    const adapterObj = adapters.find((a) => a.code === payAdapter)
    try {
      const p = await api.recordPayment({
        shipment_id: Number(payShipmentId),
        payer_name: payPayer,
        channel: adapterObj ? adapterObj.display_name : payAdapter,
        adapter_code: payAdapter,
        external_tx_id: payTxId,
        amount_tzs: Number(payAmount),
        notes: payNotes || undefined,
      })
      notifySuccess(
        lang === 'sw'
          ? `Malipo ${p.payment_ref} yamerekodiwa (${p.reconciliation_status}).`
          : `Payment ${p.payment_ref} recorded (${p.reconciliation_status}).`,
        { title: lang === 'sw' ? 'Malipo Yamerekodiwa' : 'Payment Recorded', refCode: p.payment_ref }
      )
      setPayTxId('')
      setPayNotes('')
      setShowPayModal(false)
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Malipo Yameshindikana' : 'Payment Failed' })
    }
  }

  const handleReconcile = async (paymentId: number) => {
    try {
      const p = await api.reconcilePayment(paymentId, `Reconciled by ${user.full_name}`)
      notifySuccess(
        lang === 'sw'
          ? `Malipo ${p.payment_ref} yamehakikiwa (Reconciled) na cheti kinaweza kutolewa.`
          : `Payment ${p.payment_ref} reconciled. Policy certificate can now be issued.`,
        { title: lang === 'sw' ? 'Malipo Yamehakikiwa' : 'Payment Reconciled', refCode: p.payment_ref }
      )
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Uhakiki Umeshindikana' : 'Reconciliation Failed' })
    }
  }

  const handleIssueCertificate = async (shipment: ShipmentDetail) => {
    try {
      const pol = await api.issueCertificate(shipment.id, { cover_days: 30 })
      notifySuccess(
        lang === 'sw'
          ? `Cheti cha bima ${pol.policy_no} kimetolewa rasmi kwa mzigo ${shipment.posta_tracking_id}.`
          : `Insurance certificate ${pol.policy_no} has been issued for ${shipment.posta_tracking_id}.`,
        { title: lang === 'sw' ? 'Cheti Kimetolewa' : 'Certificate Issued', refCode: pol.policy_no }
      )
      await loadAll()
      setCertModal({ policy: pol, shipment })
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Cheti Hakijatolewa' : 'Issuance Blocked' })
    }
  }

  const handleClaimCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const c = await api.submitClaim({
        reference: newClaimRef,
        loss_type: newClaimType,
        description: newClaimDesc,
      })
      notifySuccess(
        lang === 'sw'
          ? `Dai la bima ${c.claim_no} limesajiliwa kikamilifu.`
          : `Insurance claim ${c.claim_no} has been registered.`,
        { title: lang === 'sw' ? 'Dai Limesajiliwa' : 'Claim Registered', refCode: c.claim_no }
      )
      setNewClaimRef('')
      setNewClaimDesc('')
      setShowClaimModal(false)
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Usajili wa Dai Umeshindikana' : 'Claim Submission Failed' })
    }
  }

  const handleClaimUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editClaimId) return
    try {
      const c = await api.updateClaim(editClaimId, {
        status: claimStatus,
        reserve_tzs: Number(claimReserve || 0),
        approved_amount_tzs: claimApproved ? Number(claimApproved) : undefined,
        assessment_notes: claimNotes || undefined,
      })
      notifySuccess(
        lang === 'sw'
          ? `Dai ${c.claim_no} limesasishwa kuwa '${c.status}'.`
          : `Claim ${c.claim_no} updated to '${c.status}'.`,
        { title: lang === 'sw' ? 'Dai Limesasishwa' : 'Claim Updated', refCode: c.claim_no }
      )
      setEditClaimId(null)
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kusasisha Dai' : 'Claim Update Failed' })
    }
  }

  const handleUploadDoc = async (claimId: number, file: File | null) => {
    if (!file) return
    try {
      await api.uploadClaimDoc(claimId, file)
      notifySuccess(
        lang === 'sw'
          ? `Nyaraka '${file.name}' imeambatanishwa kwenye dai.`
          : `Evidence document '${file.name}' attached to claim.`,
        { title: lang === 'sw' ? 'Nyaraka Imepakiwa' : 'Document Uploaded' }
      )
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakia Nyaraka' : 'Upload Failed' })
    }
  }

  const handleProposeTariff = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const mc = await api.proposeTariff({
        version_code: tCode,
        name: tName,
        is_illustrative: false,
        min_premium_tzs: Number(tMinPrem),
        vat_rate: Number(tVat) / 100,
        regulatory_levy_rate: Number(tLevy) / 100,
        stamp_duty_tzs: Number(tStamp),
        fragile_electronics_loading: 0.0025,
        high_value_threshold_tzs: 10000000,
        product_rates: {
          LPA: Number(tLpa) / 100,
          IPA: Number(tIpa) / 100,
          LCG: Number(tLcg) / 100,
          ICG: Number(tIcg) / 100,
          FCG: Number(tIcg) / 100,
          HVC: Number(tIpa) / 100,
          SPC: 0.02,
        },
        restricted_commodities: ['Cash / Currency', 'Dangerous Goods / Explosives', 'Firearms / Weapons'],
        reason: tReason,
      })
      notifySuccess(
        lang === 'sw'
          ? `Pendekezo la tariff #${mc.id} limetumwa kwa Checker kwa ajili ya uidhinishaji.`
          : `Tariff proposal #${mc.id} queued for Maker-Checker approval.`,
        { title: lang === 'sw' ? 'Pendekezo Limetumwa' : 'Proposal Queued', refCode: `MC #${mc.id}` }
      )
      setTReason('')
      setShowTariffModal(false)
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Pendekezo Limeshindikana' : 'Proposal Failed' })
    }
  }

  const handleMcDecision = async (mcId: number, approve: boolean) => {
    try {
      const res = await api.decideMakerChecker(
        mcId,
        approve,
        approve ? `Approved by ${user.full_name}` : `Rejected by ${user.full_name}`
      )
      notifySuccess(
        lang === 'sw'
          ? `Ombi la Maker-Checker #${res.id} limewekwa '${res.status}'.`
          : `Maker-Checker request #${res.id} marked '${res.status}'.`,
        { title: lang === 'sw' ? 'Uamuzi wa Checker Umekamilika' : 'Governance Decision Saved', refCode: `MC #${res.id}` }
      )
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Hatua Imezuiwa' : 'Approval Blocked' })
    }
  }

  const handleProposeCancel = async (policyNo: string) => {
    const reason = await promptInput({
      title: lang === 'sw' ? 'Ombi la Kufuta Sera (Maker-Checker)' : 'Request Policy Cancellation',
      message:
        lang === 'sw'
          ? 'Andika sababu ya kufuta cheti hiki cha bima. Ombi litatumwa kwa Checker kuidhinishwa.'
          : 'Enter the justification to cancel this policy certificate. This request requires Maker-Checker approval.',
      refCode: policyNo,
      placeholder: lang === 'sw' ? 'Mfano: Mteja ameahirisha safari kabla ya mzigo kuondoka' : 'e.g. Customer cancelled dispatch prior to transit',
      minLength: 5,
      minLengthMessage: lang === 'sw' ? 'Sababu iwe na angalau herufi 5.' : 'Please enter at least 5 characters.',
      confirmLabel: lang === 'sw' ? 'Tuma Ombi' : 'Submit Request',
    })
    if (!reason) return
    try {
      const mc = await api.proposePolicyCancel(policyNo, reason)
      notifySuccess(
        lang === 'sw'
          ? `Ombi la kufuta sera ${policyNo} (#${mc.id}) limetumwa kwa Checker.`
          : `Cancellation request #${mc.id} for ${policyNo} submitted for Maker-Checker approval.`,
        { title: lang === 'sw' ? 'Ombi la Kufuta Limetumwa' : 'Cancellation Queued', refCode: `MC #${mc.id}` }
      )
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Ombi Limeshindikana' : 'Cancellation Request Failed' })
    }
  }

  const handleProposeRefund = async (paymentId: number, paymentRef: string) => {
    const reason = await promptInput({
      title: lang === 'sw' ? 'Ombi la Kurejesha Malipo (Refund)' : 'Request Premium Refund',
      message:
        lang === 'sw'
          ? 'Andika sababu ya kurejesha malipo haya. Ombi litatumwa kwenye foleni ya Maker-Checker.'
          : 'Provide the reason for refunding this payment. Maker-Checker approval is required before processing.',
      refCode: paymentRef,
      placeholder: lang === 'sw' ? 'Mfano: Malipo yamefanyika mara mbili / sera imefutwa' : 'e.g. Duplicate payment or cancelled shipment',
      minLength: 5,
      minLengthMessage: lang === 'sw' ? 'Sababu iwe na angalau herufi 5.' : 'Please enter at least 5 characters.',
      confirmLabel: lang === 'sw' ? 'Tuma Ombi' : 'Submit Refund',
    })
    if (!reason) return
    try {
      const mc = await api.proposePaymentRefund(paymentId, reason)
      notifySuccess(
        lang === 'sw'
          ? `Ombi la kurejesha malipo ${paymentRef} (#${mc.id}) limetumwa kwa Checker.`
          : `Refund request #${mc.id} for ${paymentRef} submitted for Maker-Checker approval.`,
        { title: lang === 'sw' ? 'Ombi la Refund Limetumwa' : 'Refund Request Queued', refCode: `MC #${mc.id}` }
      )
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Ombi la Refund Limeshindikana' : 'Refund Request Failed' })
    }
  }

  const handleProposeAuthority = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const mc = await api.proposeAuthority({
        version_code: authVersion,
        role_name: authRole,
        max_declared_value_tzs: Number(authMaxVal),
        allowed_products: ['LPA', 'IPA', 'LCG', 'ICG', 'FCG', 'HVC'],
        allowed_territories: ['Local', 'International'],
        can_approve_risk_d: authRiskD,
        can_approve_risk_e: false,
        reason: authReason,
      })
      notifySuccess(
        lang === 'sw'
          ? `Pendekezo la mamlaka ya underwriting #${mc.id} limetumwa kwa Checker.`
          : `Authority update request #${mc.id} queued for Maker-Checker approval.`,
        { title: lang === 'sw' ? 'Pendekezo Limetumwa' : 'Authority Proposal Queued', refCode: `MC #${mc.id}` }
      )
      setAuthReason('')
      setShowAuthorityModal(false)
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Pendekezo Limeshindikana' : 'Authority Proposal Failed' })
    }
  }

  const handleResetDemo = async () => {
    const ok = await confirmAction({
      title: lang === 'sw' ? 'Rejesha Data za Demo?' : 'Reset Demo Data?',
      message:
        lang === 'sw'
          ? 'Mizigo, malipo, madai, na makabidhiano yote ya majaribio yatarejeshwa kwenye rekodi 3 safi za awali.'
          : 'All test shipments, payments, claims, and handovers will be restored to the clean 3 sample records.',
      confirmLabel: lang === 'sw' ? 'Ndiyo, Rejesha' : 'Reset Demo',
    })
    if (!ok) return
    try {
      const res = await api.resetDemoData()
      notifySuccess(res.message, { title: lang === 'sw' ? 'Demo Data Imerejeshwa' : 'Demo Data Reset' })
      setSelectedId(null)
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kurejesha Data' : 'Reset Failed' })
    }
  }

  const handleSaveSplit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api.updateCommissionConfig(Number(reservePct), Number(lowePct), Number(postaPct))
      notifySuccess(
        lang === 'sw'
          ? `Mgawanyo wa mapato (LÖWE Reserve ${reservePct}% / LÖWE Ops ${lowePct}% / POSTA ${postaPct}%) umehifadhiwa.`
          : `Premium allocation updated (LÖWE Reserve ${reservePct}% / LÖWE Ops ${lowePct}% / POSTA ${postaPct}%).`,
        { title: lang === 'sw' ? 'Mgawanyo Umehifadhiwa' : 'Commission Split Saved' }
      )
      await loadAll()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kuhifadhi Mgawanyo' : 'Split Update Failed' })
    }
  }

  const handleFilterSettlement = async () => {
    try {
      const st = await api.getSettlement(fromDate || undefined, toDate || undefined)
      setSettlement(st)
      notifySuccess(
        lang === 'sw'
          ? `Ripoti ya malipo na kamisheni imechujwa (${st.summary.reconciled_count} rekodi).`
          : `Settlement statement refreshed (${st.summary.reconciled_count} reconciled record(s)).`,
        { title: lang === 'sw' ? 'Ripoti Imesasishwa' : 'Settlement Filtered' }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kuchuja Ripoti' : 'Filter Failed' })
    }
  }

  const handleDownloadPolicyPdf = async (policyNo: string) => {
    try {
      await api.downloadPdf(policyNo)
      notifySuccess(
        lang === 'sw' ? `Cheti cha bima ${policyNo} kimepakuliwa.` : `Certificate PDF ${policyNo} downloaded.`,
        { title: lang === 'sw' ? 'Cheti Kimepakuliwa' : 'Certificate Downloaded', refCode: policyNo }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakua PDF' : 'Download Failed' })
    }
  }

  const handleDownloadRegisterCsv = async () => {
    try {
      await api.downloadCsv()
      notifySuccess(
        lang === 'sw' ? 'Faili la CSV la rejesta ya mizigo limepakuliwa.' : 'Shipment register CSV exported.',
        { title: lang === 'sw' ? 'CSV Imepakuliwa' : 'CSV Exported' }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakua CSV' : 'CSV Export Failed' })
    }
  }

  const handleDownloadSettlementCsv = async () => {
    try {
      await api.downloadSettlementCsv(fromDate || undefined, toDate || undefined)
      notifySuccess(
        lang === 'sw' ? 'Faili la CSV la mgawanyo wa kamisheni limepakuliwa.' : 'Settlement statement CSV downloaded.',
        { title: lang === 'sw' ? 'Settlement CSV Tayari' : 'Settlement CSV Exported' }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakua CSV' : 'Export Failed' })
    }
  }

  const handleDownloadSettlementPdf = async () => {
    try {
      await api.downloadSettlementPdf(fromDate || undefined, toDate || undefined)
      notifySuccess(
        lang === 'sw' ? 'Taarifa rasmi ya PDF ya kamisheni imepakuliwa.' : 'Official Settlement Statement PDF downloaded.',
        { title: lang === 'sw' ? 'Statement PDF Tayari' : 'Statement PDF Downloaded' }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakua PDF' : 'Export Failed' })
    }
  }

  const filteredQueue = shipments.filter((s) => (!statusFilter ? true : s.status === statusFilter))

  return (
    <div>
      {/* SECTION: UNDERWRITING */}
      {section === 'underwriting' && (
        <div className="split-grid">
          <div className="card">
            <div className="card-header">
              <h2>{t(lang, 'queue_title')}</h2>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {authority && (
                  <span className="pill mono">Limit: TZS {fmtTzs(authority.max_declared_value_tzs)}</span>
                )}
                <select
                  style={{ width: 150 }}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="">All statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Referred">Referred</option>
                  <option value="Approved">Approved</option>
                  <option value="Issued">Issued</option>
                  <option value="Declined">Declined</option>
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Insured &amp; Goods</th>
                    <th>Value</th>
                    <th>Risk</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredQueue.map((s) => (
                    <tr key={s.id} className={selectedId === s.id ? 'selected-row' : ''}>
                      <td className="mono">
                        <strong>{s.posta_tracking_id}</strong>
                        <div className="muted">{s.product_code}</div>
                      </td>
                      <td>
                        {s.sender_name}
                        <div className="muted">{s.commodity}</div>
                      </td>
                      <td className="mono">TZS {fmtTzs(s.declared_value_tzs)}</td>
                      <td>
                        <span className={`risk-badge ${s.latest_decision?.risk_class || 'B'}`}>
                          {s.latest_decision?.risk_class || 'B'}
                        </span>
                      </td>
                      <td>
                        <span className={`pill ${s.status}`}>{s.status}</span>
                      </td>
                      <td>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => setSelectedId(s.id)}
                        >
                          {t(lang, 'review_btn')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h2>{t(lang, 'selected_title')}</h2>
            {!selectedShipment ? (
              <p className="muted">{t(lang, 'select_prompt')}</p>
            ) : (
              <>
                <div className="kv-row">
                  <span className="kv-label">Reference</span>
                  <span className="kv-val mono">{selectedShipment.insurance_ref}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Route</span>
                  <span className="kv-val">
                    {selectedShipment.origin} → {selectedShipment.destination}
                  </span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Declared Value</span>
                  <span className="kv-val mono">TZS {fmtTzs(selectedShipment.declared_value_tzs)}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Quoted Premium</span>
                  <span className="kv-val mono">
                    TZS {fmtTzs(selectedShipment.latest_quote?.total_premium_tzs)}
                  </span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Plan &amp; Delivery</span>
                  <span className="kv-val mono">
                    {selectedShipment.plan_code} · {selectedShipment.delivery_status}
                  </span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Risk Class</span>
                  <span className="kv-val">
                    <span className={`risk-badge ${selectedShipment.latest_decision?.risk_class || 'B'}`}>
                      {selectedShipment.latest_decision?.risk_class || 'B'}
                    </span>
                  </span>
                </div>
                {selectedShipment.latest_decision?.referral_flags.length ? (
                  <div className="notice-warn" style={{ marginTop: 10 }}>
                    Flags: {selectedShipment.latest_decision.referral_flags.join(', ')}
                  </div>
                ) : null}

                {selectedShipment.media.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div className="kv-label" style={{ marginBottom: 6 }}>
                      Inspection &amp; Handover Photos ({selectedShipment.media.length})
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {selectedShipment.media.map((m) => (
                        <a key={m.id} href={m.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>
                          <img
                            src={m.url}
                            alt={m.filename}
                            style={{ width: 68, height: 68, objectFit: 'cover', borderRadius: 8 }}
                          />
                          <div className="muted mono" style={{ fontSize: 10, textAlign: 'center' }}>
                            {m.stage}
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {selectedShipment.decisions.length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <div className="kv-label" style={{ marginBottom: 4 }}>
                      Decision &amp; Tracking Timeline
                    </div>
                    {selectedShipment.decisions.slice(0, 3).map((d) => (
                      <div key={d.id} className="kv-row">
                        <span className="muted">
                          <span className={`pill ${d.decision}`}>{d.decision}</span> {d.reason_code}
                        </span>
                        <span className="muted mono">{d.decider_name || 'Engine'}</span>
                      </div>
                    ))}
                    {selectedShipment.events.slice(0, 3).map((ev) => (
                      <div key={ev.id} className="kv-row">
                        <span className="muted mono">{ev.event_type}</span>
                        <span className="muted">{ev.location || '—'}</span>
                      </div>
                    ))}
                  </div>
                )}

                {['Pending', 'Referred'].includes(selectedShipment.status) ? (
                  <div style={{ marginTop: 14 }}>
                    <div className="field" style={{ marginBottom: 10 }}>
                      <label>{t(lang, 'reason_code')}</label>
                      <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
                        <option value="STANDARD_ACCEPTANCE">STANDARD_ACCEPTANCE</option>
                        <option value="SENIOR_ACCEPTANCE">SENIOR_ACCEPTANCE</option>
                        <option value="EXCEEDS_AUTHORITY_LIMIT">EXCEEDS_AUTHORITY_LIMIT</option>
                        <option value="HIGH_VALUE_REFERRAL">HIGH_VALUE_REFERRAL</option>
                        <option value="RESTRICTED_COMMODITY">RESTRICTED_COMMODITY</option>
                        <option value="INADEQUATE_PACKAGING">INADEQUATE_PACKAGING</option>
                      </select>
                    </div>
                    <div className="field">
                      <label>{t(lang, 'reason_notes')}</label>
                      <input
                        value={reasonNotes}
                        onChange={(e) => setReasonNotes(e.target.value)}
                        placeholder="Decision rationale..."
                      />
                    </div>
                    <div className="actions">
                      <button className="btn btn-primary" onClick={() => handleDecision('Approved')}>
                        {t(lang, 'btn_approve')}
                      </button>
                      <button className="btn btn-secondary" onClick={() => handleDecision('Referred')}>
                        {t(lang, 'btn_refer')}
                      </button>
                      <button className="btn btn-danger-outline" onClick={() => handleDecision('Declined')}>
                        {t(lang, 'btn_decline')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: 14 }}>
                    <span className={`pill ${selectedShipment.status}`}>{selectedShipment.status}</span>
                    {selectedShipment.policy && (
                      <div className="actions">
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() =>
                            setCertModal({ policy: selectedShipment.policy!, shipment: selectedShipment })
                          }
                        >
                          <DocumentIcon size={14} /> {t(lang, 'view_cert_btn')}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* SECTION: PAYMENTS & CERTIFICATES */}
      {section === 'payments' && (
        <>
          <div className="toolbar-row">
            <div className="muted">
              Certificates require both Underwriting Approval and Finance Reconciliation.
            </div>
            {rbac.canRecordPayment(user.role) && (
              <button className="btn btn-primary" onClick={() => setShowPayModal(true)}>
                <PlusIcon size={15} /> {t(lang, 'record_payment')}
              </button>
            )}
          </div>

          {rbac.canIssueCertificate(user.role) && shipments.some((s) => s.status === 'Approved') && (
            <div className="card section">
              <h2>Approved Shipments Ready for Certificate Issuance</h2>
              {shipments
                .filter((s) => s.status === 'Approved')
                .map((s) => {
                  const reconciled = s.payments
                    .filter((p) => p.reconciliation_status === 'Reconciled')
                    .reduce((acc, p) => acc + p.amount_tzs, 0)
                  const req = s.latest_quote?.total_premium_tzs || 0
                  return (
                    <div key={s.id} className="kv-row">
                      <div>
                        <strong className="mono">{s.insurance_ref}</strong> · {s.sender_name}
                        <div className="muted mono">
                          Reconciled TZS {fmtTzs(reconciled)} / Required TZS {fmtTzs(req)}
                        </div>
                      </div>
                      <button className="btn btn-primary btn-sm" onClick={() => handleIssueCertificate(s)}>
                        <ShieldIcon size={14} /> {t(lang, 'issue_cert_btn')}
                      </button>
                    </div>
                  )
                })}
            </div>
          )}

          <div className="card section">
            <h2>Payment Ledger</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Payment Ref</th>
                    <th>Shipment</th>
                    <th>Channel &amp; Tx ID</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.payment_ref}</td>
                      <td className="mono">{p.insurance_ref}</td>
                      <td>
                        {p.channel}
                        <div className="muted mono">{p.external_tx_id}</div>
                      </td>
                      <td className="mono">TZS {fmtTzs(p.amount_tzs)}</td>
                      <td>
                        <span className={`pill ${p.reconciliation_status}`}>{p.reconciliation_status}</span>
                      </td>
                      <td>
                        {p.reconciliation_status === 'Pending' && rbac.canReconcilePayment(user.role) ? (
                          <button className="btn btn-secondary btn-sm" onClick={() => handleReconcile(p.id)}>
                            {t(lang, 'reconcile_btn')}
                          </button>
                        ) : p.reconciliation_status === 'Reconciled' && rbac.canReconcilePayment(user.role) ? (
                          <button
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => handleProposeRefund(p.id, p.payment_ref)}
                          >
                            Refund (MC)
                          </button>
                        ) : (
                          <span className="muted">
                            {p.reconciliation_status === 'Pending'
                              ? 'Awaiting Finance'
                              : p.reconciled_by_name || 'Done'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {payments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="muted">
                        No payments recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h2>Active Policy Certificates</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Policy No</th>
                    <th>Tracking</th>
                    <th>Insured</th>
                    <th>Sum Insured</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {policies.map((pol) => (
                    <tr key={pol.id}>
                      <td className="mono">
                        <strong>{pol.policy_no}</strong>
                      </td>
                      <td className="mono">{pol.posta_tracking_id}</td>
                      <td>{pol.insured_name}</td>
                      <td className="mono">TZS {fmtTzs(pol.insured_value_tzs)}</td>
                      <td>
                        <span className={`pill ${pol.status}`}>{pol.status}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() =>
                              setCertModal({
                                policy: pol,
                                shipment: shipments.find((s) => s.id === pol.shipment_id),
                              })
                            }
                          >
                            View
                          </button>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleDownloadPolicyPdf(pol.policy_no)}
                          >
                            <DownloadIcon size={13} /> PDF
                          </button>
                          {pol.status === 'Active' && rbac.canCancelPolicy(user.role) && (
                            <button
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => handleProposeCancel(pol.policy_no)}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* SECTION: CLAIMS */}
      {section === 'claims' && (
        <>
          <div className="toolbar-row">
            <div className="muted">Loss, damage, delay &amp; short-delivery notifications</div>
            <button className="btn btn-primary" onClick={() => setShowClaimModal(true)}>
              <PlusIcon size={15} /> {t(lang, 'submit_claim')}
            </button>
          </div>

          <div className="card">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Claim No</th>
                    <th>Shipment / Policy</th>
                    <th>Loss Type &amp; Description</th>
                    <th>Reserve</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {claims.map((c) => (
                    <tr key={c.id}>
                      <td className="mono">
                        <strong>{c.claim_no}</strong>
                        <div className="muted">{c.submitted_portal.toUpperCase()}</div>
                      </td>
                      <td className="mono">
                        {c.posta_tracking_id}
                        <div className="muted">{c.policy_no || c.insurance_ref}</div>
                      </td>
                      <td>
                        <strong>{c.loss_type}</strong>
                        <div className="muted">{c.description}</div>
                        {c.documents.length > 0 && (
                          <div className="muted">Files: {c.documents.map((d) => d.filename).join(', ')}</div>
                        )}
                      </td>
                      <td className="mono">TZS {fmtTzs(c.reserve_tzs)}</td>
                      <td>
                        <span className={`pill ${c.status.split(' ')[0]}`}>{c.status}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {rbac.canAssessClaim(user.role) && (
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEditClaimId(c.id)
                                setClaimStatus(c.status)
                                setClaimReserve(String(c.reserve_tzs))
                                setClaimApproved(c.approved_amount_tzs ? String(c.approved_amount_tzs) : '')
                                setClaimNotes(c.assessment_notes || '')
                              }}
                            >
                              Assess
                            </button>
                          )}
                          <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', marginBottom: 0 }}>
                            Upload
                            <input
                              type="file"
                              style={{ display: 'none' }}
                              onChange={(e) => handleUploadDoc(c.id, e.target.files?.[0] || null)}
                            />
                          </label>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {claims.length === 0 && (
                    <tr>
                      <td colSpan={6} className="muted">
                        No claims registered.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {editClaimId && (
            <div className="modal-backdrop" onClick={() => setEditClaimId(null)}>
              <div className="modal-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h2>Assess Claim #{editClaimId}</h2>
                  <button className="icon-close-btn" onClick={() => setEditClaimId(null)}>
                    <XIcon />
                  </button>
                </div>
                <form onSubmit={handleClaimUpdate}>
                  <div className="field" style={{ marginBottom: 12 }}>
                    <label>Status</label>
                    <select value={claimStatus} onChange={(e) => setClaimStatus(e.target.value)}>
                      <option value="Notice Received">Notice Received</option>
                      <option value="Under Assessment">Under Assessment</option>
                      <option value="Approved">Approved</option>
                      <option value="Rejected">Rejected</option>
                      <option value="Settled">Settled</option>
                    </select>
                  </div>
                  <div className="form-grid" style={{ marginBottom: 12 }}>
                    <div className="field">
                      <label>Reserve (TZS)</label>
                      <input type="number" min="0" value={claimReserve} onChange={(e) => setClaimReserve(e.target.value)} />
                    </div>
                    <div className="field">
                      <label>Approved Settlement (TZS)</label>
                      <input type="number" min="0" value={claimApproved} onChange={(e) => setClaimApproved(e.target.value)} />
                    </div>
                  </div>
                  <div className="field">
                    <label>Assessment Notes</label>
                    <textarea value={claimNotes} onChange={(e) => setClaimNotes(e.target.value)} />
                  </div>
                  <div className="actions" style={{ justifyContent: 'flex-end' }}>
                    <button className="btn btn-outline" type="button" onClick={() => setEditClaimId(null)}>
                      Cancel
                    </button>
                    <button className="btn btn-primary" type="submit">
                      Save
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </>
      )}

      {/* SECTION: TARIFFS & GOVERNANCE */}
      {section === 'admin' && (
        <>
          <div className="toolbar-row">
            <div className="muted">Configure tariffs, taxes/levies &amp; delegated authority via Maker-Checker</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {rbac.canDecideMakerChecker(user.role) && (
                <button className="btn btn-secondary" onClick={() => setShowAuthorityModal(true)}>
                  <PlusIcon size={15} /> {t(lang, 'propose_authority')}
                </button>
              )}
              {rbac.canProposeTariff(user.role) && (
                <button className="btn btn-primary" onClick={() => setShowTariffModal(true)}>
                  <PlusIcon size={15} /> {t(lang, 'propose_tariff')}
                </button>
              )}
            </div>
          </div>

          <div className="two-col-equal section">
            <div className="card">
              <h2>{t(lang, 'active_tariff')}</h2>
              {tariffs.map((tf) => (
                <div
                  key={tf.id}
                  style={{
                    borderRadius: 10,
                    padding: 12,
                    marginBottom: 10,
                    background: tf.status === 'Active' ? 'var(--tint-primary)' : 'var(--surface-alt)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong className="mono">{tf.version_code}</strong>
                    <span className={`pill ${tf.status}`}>{tf.status}</span>
                  </div>
                  <div className="muted" style={{ margin: '4px 0 6px' }}>
                    {tf.name}
                  </div>
                  <div className="mono" style={{ fontSize: 12 }}>
                    LPA {fmtPct(tf.product_rates.LPA)} · IPA {fmtPct(tf.product_rates.IPA)} · LCG{' '}
                    {fmtPct(tf.product_rates.LCG)} · ICG {fmtPct(tf.product_rates.ICG)} | VAT {fmtPct(tf.vat_rate)}
                  </div>
                </div>
              ))}
            </div>

            <div className="card">
              <h2>{t(lang, 'authority_matrix')}</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Role</th>
                      <th>Max Limit</th>
                      <th>Risk D / E</th>
                      <th>Version</th>
                    </tr>
                  </thead>
                  <tbody>
                    {authorityRules.map((ar) => (
                      <tr key={ar.role_name}>
                        <td className="mono">{ar.role_name}</td>
                        <td className="mono">TZS {fmtTzs(ar.max_declared_value_tzs)}</td>
                        <td className="mono">
                          {ar.can_approve_risk_d ? 'Yes' : 'No'} / {ar.can_approve_risk_e ? 'Yes' : 'No'}
                        </td>
                        <td className="mono">{ar.version_code}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                lang={lang}
                page={auditPage}
                pageSize={AUDIT_PAGE_SIZE}
                totalItems={auditLogs.length}
                onPageChange={setAuditPage}
              />
            </div>
          </div>

          <div className="card">
            <h2>{t(lang, 'mc_queue')}</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Change</th>
                    <th>Maker</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {mcQueue.map((mc) => (
                    <tr key={mc.id}>
                      <td className="mono">#{mc.id}</td>
                      <td className="mono">
                        <strong>{mc.request_type}</strong>
                        <div className="muted">{mc.target_entity_id}</div>
                      </td>
                      <td>{mc.maker_name}</td>
                      <td>{mc.reason}</td>
                      <td>
                        <span className={`pill ${mc.status}`}>{mc.status}</span>
                      </td>
                      <td>
                        {mc.status === 'Pending' && rbac.canDecideMakerChecker(user.role) ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button className="btn btn-primary btn-sm" onClick={() => handleMcDecision(mc.id, true)}>
                              Approve
                            </button>
                            <button className="btn btn-danger-outline btn-sm" onClick={() => handleMcDecision(mc.id, false)}>
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="muted">
                            {mc.status === 'Pending' ? 'Awaiting Checker' : mc.checker_name || 'Decided'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {mcQueue.length === 0 && (
                    <tr>
                      <td colSpan={6} className="muted">
                        No pending governance requests.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* SECTION: AUDIT & REPORTS */}
      {section === 'audit' && (
        <>
          <div className="toolbar-row">
            <div className="muted">Reconciled portfolio totals and immutable audit trail</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={handleDownloadRegisterCsv}>
                <DownloadIcon size={14} /> {t(lang, 'export_csv')}
              </button>
              <button className="btn btn-secondary" onClick={() => window.print()}>
                <PrintIcon size={14} /> {t(lang, 'print_view')}
              </button>
              {rbac.isSuperAdmin(user.role) && (
                <button className="btn btn-danger-outline" onClick={handleResetDemo}>
                  Reset Demo Data
                </button>
              )}
            </div>
          </div>

          {summary && (
            <div className="kpi-grid section">
              <div className="kpi-card">
                <div className="kpi-label">Total Declared Value</div>
                <div className="kpi-num">{fmtTzs(summary.total_declared_value_tzs)}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Quoted Premiums</div>
                <div className="kpi-num">{fmtTzs(summary.total_quoted_premium_tzs)}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Reconciled Premiums</div>
                <div className="kpi-num">{fmtTzs(summary.reconciled_premium_tzs)}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Claims Reserves</div>
                <div className="kpi-num">{fmtTzs(summary.claims_reserve_tzs)}</div>
              </div>
            </div>
          )}

          {settlement && (
            <div className="card section">
              <div className="card-header">
                <h2>Premium Allocation &amp; Settlement Statement (LÖWE × POSTA)</h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="date"
                    style={{ width: 145 }}
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                  <input
                    type="date"
                    style={{ width: 145 }}
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                  <button className="btn btn-outline btn-sm" onClick={handleFilterSettlement}>
                    Filter
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={handleDownloadSettlementCsv}
                  >
                    <DownloadIcon size={13} /> Settlement CSV
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={handleDownloadSettlementPdf}
                  >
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

              {rbac.canReconcilePayment(user.role) && (
                <form
                  onSubmit={handleSaveSplit}
                  style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: 14 }}
                >
                  <div className="field" style={{ width: 140 }}>
                    <label>LÖWE Reserve (%)</label>
                    <input type="number" step="0.5" value={reservePct} onChange={(e) => setReservePct(e.target.value)} />
                  </div>
                  <div className="field" style={{ width: 130 }}>
                    <label>LÖWE Ops (%)</label>
                    <input type="number" step="0.5" value={lowePct} onChange={(e) => setLowePct(e.target.value)} />
                  </div>
                  <div className="field" style={{ width: 120 }}>
                    <label>POSTA (%)</label>
                    <input type="number" step="0.5" value={postaPct} onChange={(e) => setPostaPct(e.target.value)} />
                  </div>
                  <button className="btn btn-outline btn-sm" type="submit">
                    Update Allocation
                  </button>
                </form>
              )}
            </div>
          )}

          {analytics && analytics.branches.length > 0 && (
            <div className="card section">
              <h2>POSTA Branch Performance &amp; Loss Ratio</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>POSTA Branch</th>
                      <th>Shipments</th>
                      <th>Reconciled Prem.</th>
                      <th>Claims / Disputes</th>
                      <th>Damage Rate</th>
                      <th>Loss Ratio</th>
                      <th>Risk Flag</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.branches.map((b) => (
                      <tr key={b.branch_name}>
                        <td>
                          <strong>{b.branch_name}</strong>
                        </td>
                        <td className="mono">{b.shipment_count}</td>
                        <td className="mono">TZS {fmtTzs(b.reconciled_premium_tzs)}</td>
                        <td className="mono">
                          {b.claims_count} / {b.disputed_deliveries}
                        </td>
                        <td className="mono">{b.damage_rate_pct}%</td>
                        <td className="mono">{b.loss_ratio_pct}%</td>
                        <td>
                          <span className={`pill ${b.high_risk_alert ? 'Declined' : 'Approved'}`}>
                            {b.high_risk_alert ? 'High-Risk Alert' : 'Healthy'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                lang={lang}
                page={auditPage}
                pageSize={AUDIT_PAGE_SIZE}
                totalItems={auditLogs.length}
                onPageChange={setAuditPage}
              />
            </div>
          )}

          {rbac.canViewAudit(user.role) && (
            <div className="card">
              <h2>{t(lang, 'audit_title')}</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Timestamp (UTC)</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Object</th>
                      <th>Correlation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs
                      .slice((auditPage - 1) * AUDIT_PAGE_SIZE, auditPage * AUDIT_PAGE_SIZE)
                      .map((ev) => (
                      <tr key={ev.id}>
                        <td className="mono">{ev.created_at.slice(0, 19).replace('T', ' ')}</td>
                        <td>
                          <strong>{ev.actor_username}</strong>{' '}
                          <span className="muted mono">({ev.actor_role})</span>
                        </td>
                        <td className="mono">{ev.action}</td>
                        <td className="mono">
                          {ev.object_type}: {ev.object_id}
                        </td>
                        <td className="mono muted">{ev.correlation_id}</td>
                      </tr>
                    ))}
                    {auditLogs.length === 0 && (
                      <tr>
                        <td colSpan={5} className="muted">
                          No audit logs visible for this role.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                lang={lang}
                page={auditPage}
                pageSize={AUDIT_PAGE_SIZE}
                totalItems={auditLogs.length}
                onPageChange={setAuditPage}
              />
            </div>
          )}
        </>
      )}

      {/* Modal: Record Payment */}
      {showPayModal && (
        <div className="modal-backdrop" onClick={() => setShowPayModal(false)}>
          <div className="modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t(lang, 'record_payment')}</h2>
              <button className="icon-close-btn" onClick={() => setShowPayModal(false)}>
                <XIcon />
              </button>
            </div>
            <form onSubmit={handleRecordPayment}>
              <div className="form-grid">
                <div className="field full">
                  <label>Shipment *</label>
                  <select
                    value={payShipmentId}
                    onChange={(e) => {
                      setPayShipmentId(e.target.value)
                      const found = shipments.find((x) => String(x.id) === e.target.value)
                      if (found) {
                        setPayPayer(found.sender_name)
                        setPayAmount(String(found.latest_quote?.total_premium_tzs || ''))
                      }
                    }}
                    required
                  >
                    <option value="">-- Choose shipment --</option>
                    {shipments
                      .filter((s) => !['Declined', 'Cancelled'].includes(s.status))
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.insurance_ref} · {s.status} (TZS {fmtTzs(s.latest_quote?.total_premium_tzs)})
                        </option>
                      ))}
                  </select>
                </div>
                <div className="field">
                  <label>Channel / Adapter *</label>
                  <select value={payAdapter} onChange={(e) => setPayAdapter(e.target.value)}>
                    {adapters.map((a) => (
                      <option key={a.code} value={a.code}>
                        {a.display_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Receipt / Transaction ID *</label>
                  <input value={payTxId} onChange={(e) => setPayTxId(e.target.value)} required />
                </div>
                <div className="field">
                  <label>Payer Name *</label>
                  <input value={payPayer} onChange={(e) => setPayPayer(e.target.value)} required />
                </div>
                <div className="field">
                  <label>Amount (TZS) *</label>
                  <input type="number" min="1" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
                </div>
                <div className="field full">
                  <label>Notes</label>
                  <input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
                </div>
              </div>
              <div className="actions" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-outline" type="button" onClick={() => setShowPayModal(false)}>
                  Cancel
                </button>
                <button className="btn btn-primary" type="submit">
                  Save Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Register Claim */}
      {showClaimModal && (
        <div className="modal-backdrop" onClick={() => setShowClaimModal(false)}>
          <div className="modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t(lang, 'submit_claim')}</h2>
              <button className="icon-close-btn" onClick={() => setShowClaimModal(false)}>
                <XIcon />
              </button>
            </div>
            <form onSubmit={handleClaimCreate}>
              <div className="field" style={{ marginBottom: 12 }}>
                <label>Policy No / Tracking / Reference *</label>
                <input
                  value={newClaimRef}
                  onChange={(e) => setNewClaimRef(e.target.value)}
                  placeholder="LIP-2026-000001 or TZP2026001045"
                  required
                />
              </div>
              <div className="field" style={{ marginBottom: 12 }}>
                <label>Loss Type *</label>
                <select
                  value={newClaimType}
                  onChange={(e) =>
                    setNewClaimType(e.target.value as 'Lost' | 'Damaged' | 'Delayed' | 'Short delivery')
                  }
                >
                  <option value="Lost">Lost</option>
                  <option value="Damaged">Damaged</option>
                  <option value="Delayed">Delayed</option>
                  <option value="Short delivery">Short delivery</option>
                </select>
              </div>
              <div className="field">
                <label>Description *</label>
                <textarea value={newClaimDesc} onChange={(e) => setNewClaimDesc(e.target.value)} required />
              </div>
              <div className="actions" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-outline" type="button" onClick={() => setShowClaimModal(false)}>
                  Cancel
                </button>
                <button className="btn btn-primary" type="submit">
                  Submit Claim
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Propose Tariff */}
      {showTariffModal && (
        <div className="modal-backdrop" onClick={() => setShowTariffModal(false)}>
          <div className="modal-card" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t(lang, 'propose_tariff')}</h2>
              <button className="icon-close-btn" onClick={() => setShowTariffModal(false)}>
                <XIcon />
              </button>
            </div>
            <form onSubmit={handleProposeTariff}>
              <div className="form-grid">
                <div className="field">
                  <label>Version Code *</label>
                  <input value={tCode} onChange={(e) => setTCode(e.target.value)} required />
                </div>
                <div className="field">
                  <label>Schedule Name *</label>
                  <input value={tName} onChange={(e) => setTName(e.target.value)} required />
                </div>
                <div className="field">
                  <label>LPA Rate (%)</label>
                  <input type="number" step="0.01" value={tLpa} onChange={(e) => setTLpa(e.target.value)} />
                </div>
                <div className="field">
                  <label>IPA Rate (%)</label>
                  <input type="number" step="0.01" value={tIpa} onChange={(e) => setTIpa(e.target.value)} />
                </div>
                <div className="field">
                  <label>LCG Rate (%)</label>
                  <input type="number" step="0.01" value={tLcg} onChange={(e) => setTLcg(e.target.value)} />
                </div>
                <div className="field">
                  <label>ICG Rate (%)</label>
                  <input type="number" step="0.01" value={tIcg} onChange={(e) => setTIcg(e.target.value)} />
                </div>
                <div className="field">
                  <label>Min Premium (TZS)</label>
                  <input type="number" value={tMinPrem} onChange={(e) => setTMinPrem(e.target.value)} />
                </div>
                <div className="field">
                  <label>VAT (%)</label>
                  <input type="number" step="0.1" value={tVat} onChange={(e) => setTVat(e.target.value)} />
                </div>
                <div className="field">
                  <label>Regulatory Levy (%)</label>
                  <input type="number" step="0.1" value={tLevy} onChange={(e) => setTLevy(e.target.value)} />
                </div>
                <div className="field">
                  <label>Stamp Duty (TZS)</label>
                  <input type="number" value={tStamp} onChange={(e) => setTStamp(e.target.value)} />
                </div>
                <div className="field full">
                  <label>Justification / TIRA Guideline Ref *</label>
                  <input value={tReason} onChange={(e) => setTReason(e.target.value)} required />
                </div>
              </div>
              <div className="actions" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-outline" type="button" onClick={() => setShowTariffModal(false)}>
                  Cancel
                </button>
                <button className="btn btn-primary" type="submit">
                  Submit for Approval
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Propose Authority Limit Update */}
      {showAuthorityModal && (
        <div className="modal-backdrop" onClick={() => setShowAuthorityModal(false)}>
          <div className="modal-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t(lang, 'propose_authority')}</h2>
              <button className="icon-close-btn" onClick={() => setShowAuthorityModal(false)}>
                <XIcon />
              </button>
            </div>
            <form onSubmit={handleProposeAuthority}>
              <div className="form-grid">
                <div className="field">
                  <label>Role *</label>
                  <select value={authRole} onChange={(e) => setAuthRole(e.target.value)}>
                    <option value="underwriter">underwriter</option>
                    <option value="senior_underwriter">senior_underwriter</option>
                  </select>
                </div>
                <div className="field">
                  <label>Rule Version *</label>
                  <input value={authVersion} onChange={(e) => setAuthVersion(e.target.value)} required />
                </div>
                <div className="field full">
                  <label>Max Declared Value Limit (TZS) *</label>
                  <input
                    type="number"
                    min="1"
                    value={authMaxVal}
                    onChange={(e) => setAuthMaxVal(e.target.value)}
                    required
                  />
                </div>
                <div className="field full">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500 }}>
                    <input
                      type="checkbox"
                      checked={authRiskD}
                      onChange={(e) => setAuthRiskD(e.target.checked)}
                      style={{ width: 'auto' }}
                    />
                    Allow Risk Class D (High-Value) Approval
                  </label>
                </div>
                <div className="field full">
                  <label>Justification *</label>
                  <input
                    value={authReason}
                    onChange={(e) => setAuthReason(e.target.value)}
                    placeholder="Signed DUA addendum reference"
                    required
                  />
                </div>
              </div>
              <div className="actions" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-outline" type="button" onClick={() => setShowAuthorityModal(false)}>
                  Cancel
                </button>
                <button className="btn btn-primary" type="submit">
                  Submit for Approval
                </button>
              </div>
            </form>
          </div>
        </div>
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
