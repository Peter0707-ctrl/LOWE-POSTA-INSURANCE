import { compressFormDataImages, compressImageIfNeeded } from '../utils/imageCompress'

export interface UserSummary {
  id: number
  username: string
  email: string
  full_name: string
  role: string
  portal: string
  branch_name?: string | null
  avatar_url?: string | null
  mfa_enabled: boolean
  delegated_max_value_tzs?: number | null
}

export interface AuthoritySummary {
  version_code: string
  role_name: string
  max_declared_value_tzs: number
  allowed_products: string[]
  allowed_territories: string[]
  can_approve_risk_d: boolean
  can_approve_risk_e: boolean
}

export interface QuoteOut {
  id: number
  quote_ref: string
  tariff_version_code: string
  tariff_is_illustrative: boolean
  product_code: string
  base_rate: number
  loading_rate: number
  net_premium_tzs: number
  min_premium_applied: boolean
  vat_tzs: number
  stamp_duty_tzs: number
  levy_tzs: number
  total_premium_tzs: number
  currency: string
  risk_class: string
  referral_flags: string[]
  valid_until: string
  created_at: string
}

export interface DecisionOut {
  id: number
  risk_class: string
  referral_flags: string[]
  decision: string
  reason_code?: string | null
  reason_notes?: string | null
  decider_name?: string | null
  decider_role?: string | null
  authority_rule_version?: string | null
  escalated_to_role?: string | null
  decided_at: string
}

export interface PaymentOut {
  id: number
  payment_ref: string
  shipment_id: number
  insurance_ref?: string | null
  payer_name: string
  channel: string
  adapter_code: string
  external_tx_id: string
  amount_tzs: number
  currency: string
  reconciliation_status: string
  reconciled_by_name?: string | null
  reconciled_at?: string | null
  notes?: string | null
  created_at: string
}

export interface PolicyOut {
  id: number
  policy_no: string
  shipment_id: number
  insurance_ref: string
  posta_tracking_id: string
  product_code: string
  insurer_name: string
  insured_name: string
  cover_start: string
  cover_end: string
  insured_value_tzs: number
  liability_limit_tzs: number
  excess_terms: string
  wording_version: string
  status: string
  verification_token: string
  issued_at: string
  cancelled_at?: string | null
  cancellation_reason?: string | null
}

export interface PolicyVerificationOut {
  policy_no: string
  status: string
  valid: boolean
  product_code: string
  territory: string
  cover_start: string
  cover_end: string
  insured_masked: string
  insurer_name: string
  wording_version: string
  issued_at: string
}

export interface ShipmentEventOut {
  id: number
  event_type: string
  location?: string | null
  notes?: string | null
  source: string
  event_timestamp: string
  received_at: string
}

export interface ShipmentMediaOut {
  id: number
  stage: string
  filename: string
  url: string
  caption?: string | null
  uploaded_by_name: string
  uploaded_at: string
}

export interface HandoverSummaryOut {
  id: number
  token: string
  otp_code: string
  status: string
  expires_at: string
  handover_url: string
  qr_image_url: string
  receiver_name_signed?: string | null
  condition_notes?: string | null
  claim_no?: string | null
  confirmed_at?: string | null
}

export interface CoveragePlanOut {
  code: string
  name_en: string
  name_sw: string
  rate_adjustment: number
  excess_terms: string
  covered_perils_en: string[]
  covered_perils_sw: string[]
  exclusions_en: string[]
  exclusions_sw: string[]
}

export interface PublicHandoverInfo {
  token: string
  status: string
  expired: boolean
  expires_at: string
  posta_tracking_id: string
  insurance_ref: string
  product_code: string
  plan_code: string
  plan_name_en: string
  plan_name_sw: string
  origin: string
  destination: string
  commodity: string
  weight_kg: number
  receiver_masked: string
  policy_no?: string | null
  policy_status: string
  delivery_status: string
  claim_no?: string | null
  confirmed_at?: string | null
  receiver_name_signed?: string | null
  photos: { id: number; stage: string; filename: string; url: string; caption?: string | null; uploaded_at: string }[]
}

export interface ShipmentDetail {
  id: number
  insurance_ref: string
  posta_tracking_id: string
  product_code: string
  plan_code: string
  contract_accepted: boolean
  contract_version: string
  contract_accepted_at?: string | null
  delivery_status: string
  shipment_type: string
  territory: string
  commodity: string
  weight_kg: number
  item_count?: number
  origin: string
  destination: string
  declared_value_tzs: number
  description?: string | null
  packaging_notes?: string | null
  branch_name?: string | null
  status: string
  sender_name: string
  sender_phone?: string | null
  sender_email?: string | null
  receiver_name: string
  receiver_phone?: string | null
  receiver_email?: string | null
  created_at: string
  updated_at: string
  latest_quote?: QuoteOut | null
  latest_decision?: DecisionOut | null
  decisions: DecisionOut[]
  payments: PaymentOut[]
  policy?: PolicyOut | null
  events: ShipmentEventOut[]
  media: ShipmentMediaOut[]
  latest_handover?: HandoverSummaryOut | null
}

export interface ClaimOut {
  id: number
  claim_no: string
  shipment_id: number
  insurance_ref: string
  posta_tracking_id: string
  policy_no?: string | null
  loss_type: string
  incident_date: string
  cause?: string | null
  description: string
  submitted_portal: string
  reserve_tzs: number
  approved_amount_tzs?: number | null
  assessment_notes?: string | null
  status: string
  documents: { id: number; filename: string; content_type?: string | null; size_bytes: number; uploaded_at: string }[]
  created_at: string
  updated_at: string
}

export interface TariffOut {
  id: number
  version_code: string
  name: string
  status: string
  is_illustrative: boolean
  effective_from: string
  min_premium_tzs: number
  vat_rate: number
  stamp_duty_tzs: number
  regulatory_levy_rate: number
  fragile_electronics_loading: number
  fragile_loading?: number
  electronics_loading?: number
  daily_accumulation_limit_tzs?: number
  high_value_threshold_tzs: number
  product_rates: Record<string, number>
  restricted_commodities: string[]
  restricted_destinations?: string[]
}

export interface MakerCheckerOut {
  id: number
  request_type: string
  target_entity_type: string
  target_entity_id?: string | null
  payload: Record<string, unknown>
  reason: string
  status: string
  maker_name: string
  maker_role: string
  checker_name?: string | null
  checker_notes?: string | null
  created_at: string
  decided_at?: string | null
}

export interface AuditEventOut {
  id: number
  actor_username: string
  actor_role: string
  action: string
  object_type: string
  object_id: string
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
  correlation_id: string
  ip_address?: string | null
  created_at: string
}

export interface ReportSummary {
  shipment_count: number
  by_status: Record<string, number>
  by_product: Record<string, { count: number; declared_value_tzs: number; quoted_premium_tzs: number }>
  total_declared_value_tzs: number
  total_quoted_premium_tzs: number
  reconciled_premium_tzs: number
  pending_payment_tzs: number
  active_policies_count: number
  claims_count: number
  claims_reserve_tzs: number
  pending_maker_checker_count: number
}

export interface NotificationOut {
  id: number
  shipment_id?: number | null
  channel: string
  recipient_phone: string
  recipient_name: string
  event_type: string
  message_body: string
  provider_adapter: string
  status: string
  created_at: string
}

export interface SettlementReport {
  from_date?: string | null
  to_date?: string | null
  split_config: {
    claims_reserve_pct: number
    lowe_share_pct: number
    posta_share_pct: number
    updated_by_name: string
  }
  summary: {
    reconciled_count: number
    total_reconciled_tzs: number
    total_taxes_levies_tzs: number
    total_net_basis_tzs: number
    claims_reserve_total_tzs: number
    lowe_commission_tzs: number
    posta_distribution_share_tzs: number
  }
  items: {
    payment_ref: string
    reconciled_at: string
    insurance_ref: string
    posta_tracking_id: string
    policy_no: string
    branch_name: string
    product_code: string
    channel: string
    amount_tzs: number
    taxes_levies_tzs: number
    net_premium_basis_tzs: number
    claims_reserve_tzs: number
    lowe_commission_tzs: number
    posta_share_tzs: number
  }[]
}

export interface PortfolioAnalytics {
  by_product: {
    product_code: string
    count: number
    declared_value_tzs: number
    quoted_premium_tzs: number
  }[]
  delivery_funnel: Record<string, number>
  branches: {
    branch_name: string
    shipment_count: number
    declared_value_tzs: number
    reconciled_premium_tzs: number
    claims_count: number
    disputed_deliveries: number
    claims_reserve_tzs: number
    damage_rate_pct: number
    loss_ratio_pct: number
    high_risk_alert: boolean
  }[]
}

export interface PublicTrackOut {
  posta_tracking_id: string
  insurance_ref: string
  product_code: string
  territory: string
  shipment_type: string
  commodity: string
  origin: string
  destination: string
  sender_masked: string
  receiver_masked: string
  plan_code: string
  plan_name_en: string
  plan_name_sw: string
  underwriting_status: string
  policy_no?: string | null
  policy_status: string
  delivery_status: string
  progress_step: number
  events: {
    event_type: string
    location?: string | null
    notes?: string | null
    event_timestamp: string
  }[]
}

export interface ManagedUserOut {
  id: number
  username: string
  email: string
  full_name: string
  role: string
  portal: string
  branch_name?: string | null
  avatar_url?: string | null
  is_active: boolean
  mfa_enabled: boolean
  delegated_max_value_tzs?: number | null
}

export interface RoleCatalogItem {
  role: string
  portal: string
  title: string
  duties: string
}

const TOKEN_KEY = 'lipcams_jwt_token'

let unauthorizedHandler: ((reason: string) => void) | null = null

export function setUnauthorizedHandler(fn: ((reason: string) => void) | null): void {
  unauthorizedHandler = fn
}

export function getStoredLang(): 'en' | 'sw' {
  return localStorage.getItem('lipcams_lang') === 'sw' ? 'sw' : 'en'
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function sanitizeError(err: unknown, lang: 'en' | 'sw' = 'en'): { title: string; message: string } {
  const isSw = lang === 'sw'
  const status = err instanceof ApiError ? err.status : 0
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  const lower = raw.toLowerCase()

  const isTimeout =
    lower.includes('request timed out') ||
    lower.includes('aborterror') ||
    lower.includes('signal is aborted')

  if (isTimeout) {
    return {
      title: isSw ? 'Mtandao Uko Polepole' : 'Slow Network Timeout',
      message: isSw
        ? 'Muunganisho wa mtandao umechukua muda mrefu kujibu. Tafadhali hakikisha mtandao wako upo sawa kisha jaribu tena.'
        : 'The network took too long to respond. Please check your signal strength and try again.',
    }
  }

  const isNetwork =
    !raw ||
    lower.includes('offline') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('err_connection')

  if (isNetwork) {
    return {
      title: isSw ? 'Muunganisho Umekatika' : 'Connection Unavailable',
      message: isSw
        ? 'Imeshindwa kuwasiliana na huduma ya LÖWE kwa sasa. Tafadhali hakikisha mtandao upo sawa kisha jaribu tena.'
        : 'We could not reach the LÖWE service right now. Please check your connection and try again shortly.',
    }
  }

  const looksRawTechnical =
    status >= 500 ||
    /^request failed\s*\(\d+\)/i.test(raw) ||
    lower.includes('internal server error') ||
    lower.includes('sqlite') ||
    lower.includes('mysql') ||
    lower.includes('postgres') ||
    lower.includes('sqlalchemy') ||
    lower.includes('operationalerror') ||
    lower.includes('integrityerror') ||
    lower.includes('traceback') ||
    lower.includes('unexpected token') ||
    lower.includes('json.parse') ||
    lower.includes('typeerror:') ||
    lower.includes('syntaxerror:') ||
    lower.includes('keyerror:') ||
    lower.includes('attributeerror:') ||
    lower.includes('valueerror:') ||
    lower.includes('pydantic') ||
    lower.includes('fastapi') ||
    lower.includes('httpx') ||
    lower.includes('azampay') ||
    lower.includes('cloudflare') ||
    lower.includes('railway') ||
    lower.includes('bad gateway') ||
    lower.includes('gateway time') ||
    lower.includes('<!doctype') ||
    lower.includes('<html') ||
    lower.includes('exception') ||
    lower.includes('jwt') ||
    lower.includes('bearer token') ||
    lower.includes('x-api-key') ||
    lower.includes('delegated underwriting') ||
    lower.includes("role '") ||
    lower.includes('pyotp') ||
    lower.includes('reportlab') ||
    lower.includes('uvicorn') ||
    lower.includes('starlette') ||
    lower.includes('otp_locked') ||
    lower.includes('unexpected service response') ||
    lower.includes('/api/') ||
    lower.includes('cors') ||
    /\b(status|http|error|failed)\b[^a-z0-9]*(400|401|403|404|409|413|422|429|500|502|503|504)\b/i.test(raw)

  if (looksRawTechnical) {
    return {
      title: isSw ? 'Kuna Tatizo Limetokea' : 'Something Went Wrong',
      message: isSw
        ? 'Ombi lako halikuweza kukamilishwa kwa sasa. Hakuna taarifa iliyopotea — tafadhali jaribu tena baada ya muda mfupi.'
        : 'Your action could not be completed right now. Everything is safe — please try again in a moment.',
    }
  }

  if (status === 429) {
    return {
      title: isSw ? 'Maombi Mengi Kwa Wakati Mmoja' : 'Please Slow Down',
      message: isSw
        ? 'Umetuma maombi mengi ndani ya muda mfupi. Tafadhali subiri sekunde chache kisha jaribu tena.'
        : 'Too many requests were sent in a short time. Please wait a few seconds and try again.',
    }
  }

  if (status === 401) {
    return {
      title: isSw ? 'Uthibitisho Unahitajika' : 'Sign-In Required',
      message:
        raw && !/^request failed/i.test(raw)
          ? raw
          : isSw
          ? 'Taarifa za kuingia hazikuweza kuthibitishwa au muda wa session umekwisha. Tafadhali ingia tena.'
          : 'Your credentials could not be verified or your session has expired. Please sign in again.',
    }
  }

  if (status === 403) {
    return {
      title: isSw ? 'Huna Ruhusa ya Hatua Hii' : 'Action Not Permitted',
      message:
        raw && !/^request failed/i.test(raw)
          ? raw
          : isSw
          ? 'Akaunti yako haina ruhusa ya kufanya kitendo hiki. Wasiliana na msimamizi wako.'
          : 'Your account does not have permission for this action. Please contact your administrator.',
    }
  }

  if (status === 404) {
    return {
      title: isSw ? 'Taarifa Haijapatikana' : 'Record Not Found',
      message:
        raw && !/^request failed/i.test(raw)
          ? raw
          : isSw
          ? 'Hatukuweza kupata rekodi hiyo kwenye mfumo. Tafadhali hakiki namba uliyoingiza na ujaribu tena.'
          : 'We could not find a matching record. Please double-check the reference number and try again.',
    }
  }

  if (status === 409) {
    return {
      title: isSw ? 'Taarifa Tayari Ipo' : 'Duplicate Record',
      message: raw,
    }
  }

  if (status === 422) {
    return {
      title: isSw ? 'Hakiki Taarifa Ulizoingiza' : 'Please Check Your Details',
      message:
        raw && raw.length < 180 && !raw.includes('value_error')
          ? raw
          : isSw
          ? 'Baadhi ya sehemu hazijajazwa kwa usahihi. Tafadhali kagua fomu yako kisha ujaribu tena.'
          : 'Some fields need attention before continuing. Please review your entries and try again.',
    }
  }

  return {
    title: isSw ? 'Ombi Halikukamilika' : 'Action Could Not Be Completed',
    message: raw,
  }
}

const RETRYABLE_STATUSES = new Set([502, 503, 504])

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

async function fetchWithTimeout(
  path: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(path, { ...options, signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError('Network offline', 0)
  }

  const token = getStoredToken()
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  }
  const isFormData = options.body instanceof FormData
  if (options.body && !isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }
  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const method = (options.method || 'GET').toUpperCase()
  const maxRetries = method === 'GET' ? 2 : 0
  const timeoutMs = isFormData ? 45000 : 20000

  let res: Response | null = null
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      res = await fetchWithTimeout(path, { ...options, headers }, timeoutMs)
      if (RETRYABLE_STATUSES.has(res.status) && attempt < maxRetries) {
        await sleep(600 * (attempt + 1))
        continue
      }
      break
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError'
      if (attempt < maxRetries) {
        await sleep(650 * (attempt + 1))
        continue
      }
      if (isAbort) {
        throw new ApiError('Request timed out', 0)
      }
      throw new ApiError('Failed to fetch', 0)
    }
  }

  if (!res) {
    throw new ApiError('Failed to fetch', 0)
  }

  if (!res.ok) {
    let msg = `Request failed (${res.status})`
    try {
      const err = await res.json()
      if (typeof err.detail === 'string') {
        msg = err.detail
      } else if (Array.isArray(err.detail)) {
        msg = err.detail
          .map((d: { msg?: string }) => (d.msg || '').replace(/^Value error,\s*/i, ''))
          .filter(Boolean)
          .join('. ')
      }
    } catch {
      // ignore non-JSON body
    }
    if (res.status === 401 && token && !path.includes('/auth/login') && unauthorizedHandler) {
      const safe = sanitizeError(new ApiError(msg, 401), getStoredLang())
      unauthorizedHandler(safe.message)
    }
    throw new ApiError(msg, res.status)
  }
  const contentType = res.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new ApiError('Unexpected service response', 0)
  }
  return res.json() as Promise<T>
}

async function downloadProtectedFile(path: string, filename: string, fallbackMessage: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError('Network offline', 0)
  }
  const token = getStoredToken()
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {}
  let res: Response
  try {
    res = await fetchWithTimeout(path, { headers }, 30000)
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError'
    throw new ApiError(isAbort ? 'Request timed out' : 'Failed to fetch', 0)
  }
  if (!res.ok) {
    let msg = fallbackMessage
    try {
      const ct = res.headers.get('content-type') || ''
      if (ct.includes('application/json')) {
        const err = await res.json()
        if (typeof err.detail === 'string' && err.detail.trim()) msg = err.detail
      }
    } catch {
      // ignore non-JSON body
    }
    if (res.status === 401 && token && unauthorizedHandler) {
      const safe = sanitizeError(new ApiError(msg, 401), getStoredLang())
      unauthorizedHandler(safe.message)
    }
    throw new ApiError(msg, res.status)
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export const api = {
  demoPersonas: () =>
    request<{ demo_mode: boolean; personas: UserSummary[]; turnstile_site_key?: string | null }>(
      '/api/v1/auth/client-config'
    ),
  login: (
    username: string,
    password: string,
    mfa_code?: string,
    website_hp?: string,
    turnstile_token?: string
  ) =>
    request<{ access_token: string; user: UserSummary; demo_mode: boolean }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username,
        password,
        mfa_code: mfa_code || undefined,
        website_hp: website_hp || undefined,
        turnstile_token: turnstile_token || undefined,
      }),
    }),
  demoSwitch: (username: string) =>
    request<{ access_token: string; user: UserSummary; demo_mode: boolean }>('/api/v1/auth/demo-switch', {
      method: 'POST',
      body: JSON.stringify({ username }),
    }),
  logout: () => request<{ status: string }>('/api/v1/auth/logout', { method: 'POST' }),
  logoutAll: () => request<{ status: string; revoked_count: number }>('/api/v1/auth/logout-all', { method: 'POST' }),
  pingSession: () =>
    request<{ status: string; idle_timeout_minutes: number }>('/api/v1/auth/session/ping', { method: 'POST' }),
  listSessions: () =>
    request<{
      idle_timeout_minutes: number
      sessions: {
        session_id: string
        is_current: boolean
        ip_address: string
        user_agent: string
        created_at: string
        last_activity_at: string
      }[]
    }>('/api/v1/auth/sessions'),
  me: () =>
    request<{
      user: UserSummary
      authority: AuthoritySummary | null
      demo_mode: boolean
      idle_timeout_minutes?: number
    }>('/api/v1/auth/me'),
  updateProfile: (payload: { full_name: string; email: string; branch_name?: string | null }) =>
    request<UserSummary>('/api/v1/auth/me', { method: 'PATCH', body: JSON.stringify(payload) }),
  changePassword: (current_password: string, new_password: string) =>
    request<{ status: string; message: string }>('/api/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password }),
    }),
  uploadAvatar: async (file: File) => {
    const optimized = await compressImageIfNeeded(file, {
      maxDimension: 512,
      quality: 0.8,
      minSizeBytes: 60 * 1024,
    })
    const fd = new FormData()
    fd.append('file', optimized, optimized.name)
    return request<UserSummary>('/api/v1/auth/me/avatar', { method: 'POST', body: fd })
  },
  removeAvatar: () => request<UserSummary>('/api/v1/auth/me/avatar', { method: 'DELETE' }),
  setupMfa: () => request<{ secret: string; otpauth_uri: string }>('/api/v1/auth/mfa/setup', { method: 'POST' }),
  enableMfa: (code: string) =>
    request<{ status: string; mfa_enabled: boolean }>('/api/v1/auth/mfa/enable', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  // Shipments & Quotes
  estimateQuote: (payload: {
    product_code?: string | null
    plan_code?: string
    shipment_type: string
    territory: string
    commodity: string
    item_count?: number
    declared_value_tzs: number
    sender_name?: string
    destination?: string
  }) =>
    request<{
      tariff_version_code: string
      tariff_is_illustrative: boolean
      product_code: string
      plan_code: string
      base_rate: number
      loading_rate: number
      plan_rate: number
      item_count?: number
      net_premium_tzs: number
      min_premium_applied: boolean
      vat_tzs: number
      stamp_duty_tzs: number
      levy_tzs: number
      total_premium_tzs: number
      risk_class: string
      referral_flags: string[]
      excess_terms: string
    }>('/api/v1/quotes/estimate', { method: 'POST', body: JSON.stringify(payload) }),

  listPlans: () => request<{ contract_version: string; plans: CoveragePlanOut[] }>('/api/v1/plans'),

  uploadShipmentMedia: async (shipmentId: number, file: File, stage = 'DISPATCH', caption?: string) => {
    const optimized = await compressImageIfNeeded(file, { maxDimension: 1280, quality: 0.76 })
    const fd = new FormData()
    fd.append('file', optimized, optimized.name)
    fd.append('stage', stage)
    if (caption) fd.append('caption', caption)
    return request<ShipmentMediaOut>(`/api/v1/shipments/${shipmentId}/media`, { method: 'POST', body: fd })
  },

  updateTransitStatus: (shipmentId: number, delivery_status: string, location?: string, notes?: string) =>
    request<{ shipment_id: number; delivery_status: string }>(`/api/v1/shipments/${shipmentId}/transit-status`, {
      method: 'POST',
      body: JSON.stringify({ delivery_status, location, notes }),
    }),

  generateHandover: (shipmentId: number, ttl_minutes = 30) =>
    request<HandoverSummaryOut & { shipment_id: number; insurance_ref: string; posta_tracking_id: string }>(
      `/api/v1/shipments/${shipmentId}/handover/generate`,
      { method: 'POST', body: JSON.stringify({ ttl_minutes }) }
    ),

  getPublicHandover: (token: string) =>
    request<PublicHandoverInfo>(`/api/v1/handover/${encodeURIComponent(token)}`),

  getPublicHandoverByTracking: (trackingId: string) =>
    request<PublicHandoverInfo>(`/api/v1/handover/track/${encodeURIComponent(trackingId)}`),

  eserviceLookup: (code: string) =>
    request<PublicHandoverInfo>(`/api/v1/e-service/lookup/${encodeURIComponent(code)}`),

  markHandedOver: (shipmentId: number) =>
    request<
      HandoverSummaryOut & {
        shipment_id: number
        insurance_ref: string
        posta_tracking_id: string
        delivery_status: string
        eservice_url: string
        sms_sent_to?: string | null
      }
    >(`/api/v1/shipments/${shipmentId}/mark-handed-over`, { method: 'POST' }),

  initiateAzamPay: (payload: {
    shipment_id: number
    account_number: string
    provider: 'Mpesa' | 'TigoPesa' | 'AirtelMoney' | 'Halopesa' | 'Azampesa'
    payer_name: string
  }) =>
    request<{
      payment_ref: string
      amount_tzs: number
      currency: string
      status: string
      message: string
    }>('/api/v1/payments/azampay/initiate', { method: 'POST', body: JSON.stringify(payload) }),

  confirmPublicHandover: async (token: string, formData: FormData) => {
    const optimizedFd = await compressFormDataImages(formData, { maxDimension: 1280, quality: 0.76 })
    return request<{
      status: string
      delivery_status: string
      confirmed_at: string
      claim_no?: string | null
      photos_saved: number
    }>(`/api/v1/handover/${encodeURIComponent(token)}/confirm`, {
      method: 'POST',
      body: optimizedFd,
    })
  },

  assistedCounterHandover: async (shipmentId: number, formData: FormData) => {
    const optimizedFd = await compressFormDataImages(formData, { maxDimension: 1280, quality: 0.76 })
    return request<{
      status: string
      handover_mode: string
      delivery_status: string
      confirmed_at: string
      claim_no?: string | null
      photos_saved: number
    }>(`/api/v1/shipments/${shipmentId}/handover/assisted`, {
      method: 'POST',
      body: optimizedFd,
    })
  },

  downloadParcelLabel: (shipmentId: number, trackingId: string) =>
    downloadProtectedFile(
      `/api/v1/shipments/${shipmentId}/label.pdf`,
      `LABEL-${trackingId}.pdf`,
      'Unable to generate parcel label PDF'
    ),

  createShipment: (payload: Record<string, unknown>) =>
    request<ShipmentDetail>('/api/v1/shipments', { method: 'POST', body: JSON.stringify(payload) }),
  listShipments: (params?: { status?: string; q?: string }) => {
    const qs = new URLSearchParams()
    if (params?.status) qs.set('status', params.status)
    if (params?.q) qs.set('q', params.q)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return request<ShipmentDetail[]>(`/api/v1/shipments${suffix}`)
  },
  getShipment: (refOrTracking: string) =>
    request<ShipmentDetail>(`/api/v1/shipments/${encodeURIComponent(refOrTracking)}`),

  // Underwriting
  recordDecision: (shipmentId: number, payload: { decision: string; reason_code: string; reason_notes?: string }) =>
    request<ShipmentDetail>(`/api/v1/shipments/${shipmentId}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Payments & Policies
  listPaymentAdapters: () =>
    request<{ code: string; display_name: string; mode: string; description: string }[]>('/api/v1/payments/adapters'),
  listPayments: () => request<PaymentOut[]>('/api/v1/payments'),
  recordPayment: (payload: Record<string, unknown>) =>
    request<PaymentOut>('/api/v1/payments', { method: 'POST', body: JSON.stringify(payload) }),
  reconcilePayment: (paymentId: number, notes?: string) =>
    request<PaymentOut>(`/api/v1/payments/${paymentId}/reconcile`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    }),
  issueCertificate: (shipmentId: number, payload: Record<string, unknown> = {}) =>
    request<PolicyOut>(`/api/v1/policies/issue/${shipmentId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listPolicies: () => request<PolicyOut[]>('/api/v1/policies'),
  verifyPolicyPublic: (policyNo: string) =>
    request<PolicyVerificationOut>(`/api/v1/policies/${encodeURIComponent(policyNo)}`),

  downloadPdf: (policyNo: string) =>
    downloadProtectedFile(
      `/api/v1/policies/${encodeURIComponent(policyNo)}/pdf`,
      `${policyNo}.pdf`,
      'Unable to download PDF certificate'
    ),

  // Claims
  listClaims: () => request<ClaimOut[]>('/api/v1/claims'),
  submitClaim: (payload: Record<string, unknown>) =>
    request<ClaimOut>('/api/v1/claims/notices', { method: 'POST', body: JSON.stringify(payload) }),
  updateClaim: (claimId: number, payload: Record<string, unknown>) =>
    request<ClaimOut>(`/api/v1/claims/${claimId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  uploadClaimDoc: async (claimId: number, file: File) => {
    const optimized = await compressImageIfNeeded(file, { maxDimension: 1400, quality: 0.78 })
    const fd = new FormData()
    fd.append('file', optimized, optimized.name)
    return request<ClaimOut>(`/api/v1/claims/${claimId}/documents`, { method: 'POST', body: fd })
  },

  // Admin, Governance, Audit, Reports
  getActiveTariff: () => request<TariffOut>('/api/v1/tariffs/active'),
  listTariffs: () => request<TariffOut[]>('/api/v1/tariffs'),
  listAuthorityRules: () => request<AuthoritySummary[]>('/api/v1/authority-rules'),
  listMakerChecker: () => request<MakerCheckerOut[]>('/api/v1/maker-checker'),
  proposeTariff: (payload: Record<string, unknown>) =>
    request<MakerCheckerOut>('/api/v1/maker-checker/tariff', { method: 'POST', body: JSON.stringify(payload) }),
  proposeAuthority: (payload: Record<string, unknown>) =>
    request<MakerCheckerOut>('/api/v1/maker-checker/authority', { method: 'POST', body: JSON.stringify(payload) }),
  proposePolicyCancel: (policy_no: string, reason: string) =>
    request<MakerCheckerOut>('/api/v1/maker-checker/policy-cancel', {
      method: 'POST',
      body: JSON.stringify({ policy_no, reason }),
    }),
  proposePaymentRefund: (payment_id: number, reason: string) =>
    request<MakerCheckerOut>('/api/v1/maker-checker/payment-refund', {
      method: 'POST',
      body: JSON.stringify({ payment_id, reason }),
    }),
  resetDemoData: () =>
    request<{ status: string; message: string }>('/api/v1/admin/reset-demo', { method: 'POST' }),
  decideMakerChecker: (id: number, approve: boolean, notes?: string) =>
    request<MakerCheckerOut>(`/api/v1/maker-checker/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify({ approve, notes }),
    }),
  listAudit: () => request<AuditEventOut[]>('/api/v1/audit'),
  getSummary: () => request<ReportSummary>('/api/v1/reports/summary'),
  getAnalytics: () => request<PortfolioAnalytics>('/api/v1/reports/analytics'),

  // Notifications / SMS Outbox
  listNotifications: () => request<NotificationOut[]>('/api/v1/notifications'),
  sendTestNotification: (payload: {
    recipient_phone: string
    recipient_name: string
    channel: string
    message_body: string
  }) => request<{ id: number; status: string }>('/api/v1/notifications/test', { method: 'POST', body: JSON.stringify(payload) }),

  // Commission & Settlement
  getSettlement: (from_date?: string, to_date?: string) => {
    const qs = new URLSearchParams()
    if (from_date) qs.set('from_date', from_date)
    if (to_date) qs.set('to_date', to_date)
    const suf = qs.toString() ? `?${qs.toString()}` : ''
    return request<SettlementReport>(`/api/v1/reports/settlement${suf}`)
  },
  updateCommissionConfig: (claims_reserve_pct: number, lowe_share_pct: number, posta_share_pct: number) =>
    request<{ claims_reserve_pct: number; lowe_share_pct: number; posta_share_pct: number }>(
      '/api/v1/reports/commission-config',
      { method: 'PUT', body: JSON.stringify({ claims_reserve_pct, lowe_share_pct, posta_share_pct }) }
    ),
  downloadSettlementCsv: (from_date?: string, to_date?: string) => {
    const qs = new URLSearchParams()
    if (from_date) qs.set('from_date', from_date)
    if (to_date) qs.set('to_date', to_date)
    const suf = qs.toString() ? `?${qs.toString()}` : ''
    return downloadProtectedFile(
      `/api/v1/reports/settlement.csv${suf}`,
      'lowe-settlement-statement.csv',
      'Unable to export settlement CSV'
    )
  },
  downloadSettlementPdf: (from_date?: string, to_date?: string) => {
    const qs = new URLSearchParams()
    if (from_date) qs.set('from_date', from_date)
    if (to_date) qs.set('to_date', to_date)
    const suf = qs.toString() ? `?${qs.toString()}` : ''
    return downloadProtectedFile(
      `/api/v1/reports/settlement.pdf${suf}`,
      'lowe-settlement-statement.pdf',
      'Unable to export settlement PDF'
    )
  },

  // Integrations, Webhook Simulator & TIRAMIS
  getIntegrationsOverview: () =>
    request<{
      posta_api_clients: {
        client_name: string
        key_prefix: string
        is_active: boolean
        scopes: string[]
        webhook_endpoint: string
        webhook_signature_header: string
      }[]
      payment_adapters: { code: string; display_name: string; mode: string; description: string }[]
      sms_adapters: { code: string; name: string; mode: string; description: string }[]
      tiramis_readiness: {
        regulator: string
        system: string
        status: string
        insurer_placeholder: string
        contract_version: string
      }
    }>('/api/v1/integrations/overview'),
  simulateWebhook: (payload: { tracking_id: string; event_type: string; location: string; notes?: string }) =>
    request<{ status: string; shipment_ref: string; delivery_status: string; hmac_signature: string }>(
      '/api/v1/integrations/simulate-webhook',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  getTiramisPreview: (policyNo: string) =>
    request<{ tiramis_schema_version: string; submission_mode: string; payload: Record<string, unknown> }>(
      `/api/v1/integrations/tiramis-preview/${encodeURIComponent(policyNo)}`
    ),

  // Public Self-Service Track
  publicTrackParcel: (trackingId: string) =>
    request<PublicTrackOut>(`/api/v1/public/track?q=${encodeURIComponent(trackingId.trim())}`),

  // User & Role Management (POSTA Admin, LÖWE Admin, Super Admin)
  listManagedUsers: (portal?: string) =>
    request<ManagedUserOut[]>(portal ? `/api/v1/users?portal=${encodeURIComponent(portal)}` : '/api/v1/users'),
  getRolesMatrix: () =>
    request<{ assignable_roles: RoleCatalogItem[]; all_roles: RoleCatalogItem[] }>('/api/v1/users/roles-matrix'),
  createManagedUser: (payload: Record<string, unknown>) =>
    request<ManagedUserOut>('/api/v1/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateManagedUser: (userId: number, payload: Record<string, unknown>) =>
    request<ManagedUserOut>(`/api/v1/users/${userId}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminResetPassword: (userId: number, new_password: string) =>
    request<{ status: string; message: string }>(`/api/v1/users/${userId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ new_password }),
    }),
  downloadCsv: () =>
    downloadProtectedFile(
      '/api/v1/reports/shipments.csv',
      'lowe-shipment-register.csv',
      'Unable to export CSV'
    ),
}

export function fmtTzs(val: number | null | undefined): string {
  return Number(val || 0).toLocaleString('en-TZ', { maximumFractionDigits: 0 })
}

export function fmtPct(rate: number | null | undefined): string {
  return `${(Number(rate || 0) * 100).toFixed(2)}%`
}
