import React, { useCallback, useEffect, useRef } from 'react'

type TurnstileWidgetId = string

interface TurnstileRenderOptions {
  sitekey: string
  action: string
  theme?: 'light' | 'dark' | 'auto'
  callback: (token: string) => void
  'expired-callback'?: () => void
  'error-callback'?: () => void
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => TurnstileWidgetId
  reset: (widgetId: TurnstileWidgetId) => void
  remove?: (widgetId: TurnstileWidgetId) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

interface Props {
  siteKey: string
  action: string
  resetTrigger: number
  onToken: (token: string) => void
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

export const TurnstileWidget: React.FC<Props> = ({ siteKey, action, resetTrigger, onToken }) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<TurnstileWidgetId | null>(null)
  const onTokenRef = useRef(onToken)

  useEffect(() => {
    onTokenRef.current = onToken
  }, [onToken])

  const renderWidget = useCallback(() => {
    if (!siteKey || !containerRef.current || widgetIdRef.current !== null || !window.turnstile?.render) {
      return
    }
    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      action,
      theme: 'light',
      callback: (token: string) => onTokenRef.current(token),
      'expired-callback': () => onTokenRef.current(''),
      'error-callback': () => onTokenRef.current(''),
    })
  }, [siteKey, action])

  useEffect(() => {
    if (!siteKey) return

    let script = document.querySelector(`script[src="${SCRIPT_SRC}"]`) as HTMLScriptElement | null
    if (!script) {
      script = document.createElement('script')
      script.src = SCRIPT_SRC
      script.async = true
      script.defer = true
      document.head.appendChild(script)
    }

    const handleReady = () => {
      if (window.turnstile?.render) {
        renderWidget()
      }
    }
    script.addEventListener('load', handleReady)

    if (window.turnstile?.render) {
      renderWidget()
    }

    let attempts = 0
    const timer = window.setInterval(() => {
      attempts += 1
      if (window.turnstile?.render) {
        window.clearInterval(timer)
        renderWidget()
      } else if (attempts >= 80) {
        window.clearInterval(timer)
      }
    }, 150)

    return () => {
      script?.removeEventListener('load', handleReady)
      window.clearInterval(timer)
      if (widgetIdRef.current !== null && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current)
        } catch {
          // ignore cleanup failure
        }
        widgetIdRef.current = null
      }
    }
  }, [siteKey, renderWidget])

  useEffect(() => {
    if (resetTrigger > 0 && widgetIdRef.current !== null && window.turnstile?.reset) {
      try {
        window.turnstile.reset(widgetIdRef.current)
      } catch {
        // ignore reset failure
      }
      onTokenRef.current('')
    }
  }, [resetTrigger])

  if (!siteKey) return null

  return (
    <div style={{ display: 'flex', justifyContent: 'center', margin: '10px 0 14px' }}>
      <div ref={containerRef} style={{ minHeight: 65 }} />
    </div>
  )
}
