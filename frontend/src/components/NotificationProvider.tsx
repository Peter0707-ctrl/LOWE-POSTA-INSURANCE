import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { sanitizeError } from '../api/client'
import { Lang } from '../i18n/translations'

export type NotifyKind = 'success' | 'error' | 'warning' | 'info'

export interface NotifyOptions {
  title?: string
  refCode?: string
  primaryLabel?: string
  secondaryLabel?: string
  onPrimary?: () => void
}

interface ActiveNotification {
  id: number
  kind: NotifyKind
  title: string
  message: string
  refCode?: string
  primaryLabel: string
  secondaryLabel?: string
  onPrimary?: () => void
}

interface NotificationContextValue {
  notifySuccess: (message: string, options?: NotifyOptions) => void
  notifyError: (errOrMessage: unknown, options?: NotifyOptions) => void
  notifyWarning: (message: string, options?: NotifyOptions) => void
  notifyInfo: (message: string, options?: NotifyOptions) => void
  dismiss: () => void
}

const NotificationContext = createContext<NotificationContextValue | null>(null)

export const useNotify = (): NotificationContextValue => {
  const ctx = useContext(NotificationContext)
  if (!ctx) {
    throw new Error('useNotify must be used within a NotificationProvider')
  }
  return ctx
}

interface ProviderProps {
  lang: Lang
  children: React.ReactNode
}

export const NotificationProvider: React.FC<ProviderProps> = ({ lang, children }) => {
  const [queue, setQueue] = useState<ActiveNotification[]>([])
  const current = queue[0] || null

  const enqueue = useCallback((item: Omit<ActiveNotification, 'id'>) => {
    setQueue((prev) => [...prev, { ...item, id: Date.now() + Math.random() }])
  }, [])

  const dismiss = useCallback(() => {
    setQueue((prev) => prev.slice(1))
  }, [])

  const notifySuccess = useCallback(
    (message: string, options?: NotifyOptions) => {
      const isSw = lang === 'sw'
      enqueue({
        kind: 'success',
        title: options?.title || (isSw ? 'Imefanikiwa' : 'Completed Successfully'),
        message,
        refCode: options?.refCode,
        primaryLabel: options?.primaryLabel || (isSw ? 'Sawa, Endelea' : 'Continue'),
        secondaryLabel: options?.secondaryLabel,
        onPrimary: options?.onPrimary,
      })
    },
    [lang, enqueue]
  )

  const notifyError = useCallback(
    (errOrMessage: unknown, options?: NotifyOptions) => {
      const isSw = lang === 'sw'
      const clean = sanitizeError(errOrMessage, lang)
      enqueue({
        kind: 'error',
        title: options?.title || clean.title,
        message: clean.message,
        refCode: options?.refCode,
        primaryLabel:
          options?.primaryLabel ||
          (options?.onPrimary ? (isSw ? 'Jaribu Tena' : 'Try Again') : isSw ? 'Sawa, Nimeelewa' : 'Got It'),
        secondaryLabel: options?.secondaryLabel || (options?.onPrimary ? (isSw ? 'Rudi' : 'Go Back') : undefined),
        onPrimary: options?.onPrimary,
      })
    },
    [lang, enqueue]
  )

  const notifyWarning = useCallback(
    (message: string, options?: NotifyOptions) => {
      const isSw = lang === 'sw'
      enqueue({
        kind: 'warning',
        title: options?.title || (isSw ? 'Tahadhari Muhimu' : 'Please Note'),
        message,
        refCode: options?.refCode,
        primaryLabel: options?.primaryLabel || (isSw ? 'Sawa' : 'Understood'),
        secondaryLabel: options?.secondaryLabel,
        onPrimary: options?.onPrimary,
      })
    },
    [lang, enqueue]
  )

  const notifyInfo = useCallback(
    (message: string, options?: NotifyOptions) => {
      const isSw = lang === 'sw'
      enqueue({
        kind: 'info',
        title: options?.title || (isSw ? 'Taarifa' : 'Information'),
        message,
        refCode: options?.refCode,
        primaryLabel: options?.primaryLabel || (isSw ? 'Sawa' : 'Okay'),
        secondaryLabel: options?.secondaryLabel,
        onPrimary: options?.onPrimary,
      })
    },
    [lang, enqueue]
  )

  useEffect(() => {
    if (!current) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [current, dismiss])

  const handlePrimary = () => {
    const action = current?.onPrimary
    dismiss()
    if (action) action()
  }

  return (
    <NotificationContext.Provider value={{ notifySuccess, notifyError, notifyWarning, notifyInfo, dismiss }}>
      {children}

      {current && (
        <div
          className="lip-notify-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lip-notify-title"
          onClick={dismiss}
        >
          <div className="lip-notify-wrap" onClick={(e) => e.stopPropagation()}>
            <div className="lip-notify-card">
              <div className={`lip-notify-badge ${current.kind}`} aria-hidden="true">
                {current.kind === 'success' && (
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                )}
                {current.kind === 'error' && (
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                    <path d="M12 7v6" />
                    <path d="M12 17h.01" />
                  </svg>
                )}
                {current.kind === 'warning' && (
                  <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6l7-3z" />
                    <path d="M12 9v4" />
                    <path d="M12 16h.01" />
                  </svg>
                )}
                {current.kind === 'info' && (
                  <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 11v5" />
                    <path d="M12 8h.01" />
                  </svg>
                )}
              </div>

              <h3 id="lip-notify-title" className="lip-notify-title">
                {current.title}
              </h3>

              <p className="lip-notify-msg">{current.message}</p>

              {current.refCode && <div className="lip-notify-ref mono">{current.refCode}</div>}

              <div className={`lip-notify-actions ${current.secondaryLabel ? 'two-btn' : 'one-btn'}`}>
                <button
                  type="button"
                  className="btn btn-primary lip-notify-btn"
                  onClick={handlePrimary}
                  autoFocus
                >
                  {current.primaryLabel}
                </button>
                {current.secondaryLabel && (
                  <button
                    type="button"
                    className="btn btn-secondary lip-notify-btn"
                    onClick={dismiss}
                  >
                    {current.secondaryLabel}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </NotificationContext.Provider>
  )
}
