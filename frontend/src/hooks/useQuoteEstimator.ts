import { useEffect, useState } from 'react'
import { api } from '../api/client'

export interface QuoteEstimateResult {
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
}

interface SingleQuoteInput {
  enabled: boolean
  product_code?: string | null
  plan_code?: string
  shipment_type: string
  territory: string
  commodity: string
  item_count: number
  declared_value_tzs: number
  sender_name?: string
  destination?: string
}

export function useLiveQuoteEstimate(input: SingleQuoteInput): QuoteEstimateResult | null {
  const [liveQuote, setLiveQuote] = useState<QuoteEstimateResult | null>(null)
  const {
    enabled,
    product_code,
    plan_code,
    shipment_type,
    territory,
    commodity,
    item_count,
    declared_value_tzs,
    sender_name,
    destination,
  } = input

  useEffect(() => {
    if (!enabled || !declared_value_tzs || declared_value_tzs <= 0) {
      setLiveQuote(null)
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      api
        .estimateQuote({
          product_code: product_code || null,
          plan_code,
          shipment_type,
          territory,
          commodity,
          item_count: Math.max(1, item_count || 1),
          declared_value_tzs,
          sender_name: sender_name || undefined,
          destination: destination || undefined,
        })
        .then((res) => {
          if (!cancelled) setLiveQuote(res)
        })
        .catch(() => {
          if (!cancelled) setLiveQuote(null)
        })
    }, 200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [
    enabled,
    product_code,
    plan_code,
    shipment_type,
    territory,
    commodity,
    item_count,
    declared_value_tzs,
    sender_name,
    destination,
  ])

  return liveQuote
}

interface MultiPlanQuoteInput {
  enabled: boolean
  shipment_type: string
  territory: string
  commodity: string
  item_count: number
  declared_value_tzs: number
  destination?: string
  onError?: (err: unknown) => void
}

export function useMultiPlanQuotes(input: MultiPlanQuoteInput) {
  const [results, setResults] = useState<Record<string, QuoteEstimateResult>>({})
  const [loading, setLoading] = useState(false)
  const {
    enabled,
    shipment_type,
    territory,
    commodity,
    item_count,
    declared_value_tzs,
    destination,
    onError,
  } = input

  useEffect(() => {
    if (!enabled) return
    if (!declared_value_tzs || declared_value_tzs <= 0) {
      setResults({})
      return
    }
    let cancelled = false
    setLoading(true)
    const timer = window.setTimeout(async () => {
      try {
        const planCodes = ['STANDARD', 'COMPREHENSIVE', 'FRAGILE_SHIELD'] as const
        const responses = await Promise.all(
          planCodes.map((pc) =>
            api.estimateQuote({
              plan_code: pc,
              shipment_type,
              territory,
              commodity,
              item_count: Math.max(1, item_count || 1),
              declared_value_tzs,
              destination: destination || undefined,
            })
          )
        )
        if (!cancelled) {
          const next: Record<string, QuoteEstimateResult> = {}
          planCodes.forEach((pc, idx) => {
            next[pc] = responses[idx]
          })
          setResults(next)
        }
      } catch (err) {
        if (!cancelled && onError) onError(err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 220)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [enabled, shipment_type, territory, commodity, item_count, declared_value_tzs, destination])

  return { qResults: results, qLoading: loading }
}
