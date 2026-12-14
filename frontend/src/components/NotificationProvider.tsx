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

export interface ConfirmOptions {
  title: string
  message: string
  refCode?: string
  kind?: NotifyKind
  confirmLabel?: string
  cancelLabel?: string
}

export interface PromptOptions {
  title: string
  message: string
  refCode?: string
  kind?: NotifyKind
  placeholder?: string
  defaultValue?: string
  inputType?: 'text' | 'password'
  minLength?: number
  minLengthMessage?: string
  confirmLabel?: string
  cancelLabel?: string
}

interface ActiveNotification {
  id: number
  mode: 'alert' | 'confirm' | 'prompt'
  kind: NotifyKind
  title: string
  message: string
  refCode?: string
  primaryLabel: string
  secondaryLabel?: string
  onPrimary?: () => void
  // Prompt/Confirm interactive fields
  placeholder?: string
  defaultValue?: string
  inputType?: 'text' | 'password'
  minLength?: number
  minLengthMessage?: string
  resolveConfirm?: (ok: boolean) => void
  resolvePrompt?: (val: string | null) => void
}

interface NotificationContextValue {
  notifySuccess: (message: string, options?: NotifyOptions) => void
  notifyError: (errOrMessage: unknown, options?: NotifyOptions) => void
  notifyWarning: (message: string, options?: NotifyOptions) => void
  notifyInfo: (message: string, options?: NotifyOptions) => void
  confirmAction: (options: ConfirmOptions) => Promise<boolean>
  promptInput: (options: PromptOptions) => Promise<string | null>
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
  const [inputVal, setInputVal] = useState('')
  const [inputErr, setInputErr] = useState<string | null>(null)
  const current = queue[0] || null

  // Reset input whenever the active dialog changes
  useEffect(() => {
    setInputVal(current?.defaultValue || '')
    setInputErr(null)
  }, [current?.id, current?.defaultValue])

  const enqueue = useCallback((item: Omit<ActiveNotification, 'id'>) => {
    setQueue((prev) => [...prev, { ...item, id: Date.now() + Math.random() }])
  }, [])

  const dismiss = useCallback(() => {
    setQueue((prev) => {
      const head = prev[0]
      if (head?.mode === 'confirm' && head.resolveConfirm) head.resolveConfirm(false)
      if (head?.mode === 'prompt' && head.resolvePrompt) head.resolvePrompt(null)
      return prev.slice(1)
    })
  }, [])

  const notifySuccess = useCallback(
    (message: string, options?: NotifyOptions) => {
      const isSw = lang === 'sw'
      enqueue({
        mode: 'alert',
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
        mode: 'alert',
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
        mode: 'alert',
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
        mode: 'alert',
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

  const confirmAction = useCallback(
    (options: ConfirmOptions): Promise<boolean> => {
      const isSw = lang === 'sw'
      return new Promise<boolean>((resolve) => {
        enqueue({
          mode: 'confirm',
          kind: options.kind || 'warning',
          title: options.title,
          message: options.message,
          refCode: options.refCode,
          primaryLabel: options.confirmLabel || (isSw ? 'Ndiyo, Endelea' : 'Confirm'),
          secondaryLabel: options.cancelLabel || (isSw ? 'Ghairi' : 'Cancel'),
          resolveConfirm: resolve,
        })
      })
    },
    [lang, enqueue]
  )

  const promptInput = useCallback(
    (options: PromptOptions): Promise<string | null> => {
      const isSw = lang === 'sw'
      return new Promise<string | null>((resolve) => {
        enqueue({
          mode: 'prompt',
          kind: options.kind || 'warning',
          title: options.title,
          message: options.message,
          refCode: options.refCode,
          placeholder: options.placeholder,
          defaultValue: options.defaultValue || '',
          inputType: options.inputType || 'text',
          minLength: options.minLength,
          minLengthMessage: options.minLengthMessage,
          primaryLabel: options.confirmLabel || (isSw ? 'Wasilisha' : 'Submit'),
          secondaryLabel: options.cancelLabel || (isSw ? 'Ghairi' : 'Cancel'),
          resolvePrompt: resolve,
        })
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

  const handlePrimary = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!current) return

    if (current.mode === 'confirm') {
      const resolve = current.resolveConfirm
      setQueue((prev) => prev.slice(1))
      if (resolve) resolve(true)
      return
    }

    if (current.mode === 'prompt') {
      const trimmed = inputVal.trim()
      const minLen = current.minLength ?? 1
      if (trimmed.length < minLen) {
        setInputErr(
          current.minLengthMessage ||
            (lang === 'sw'
              ? `Tafadhali weka angalau herufi ${minLen}.`
              : `Please enter at least ${minLen} characters.`)
        )
        return
      }
      const resolve = current.resolvePrompt
      setQueue((prev) => prev.slice(1))
      if (resolve) resolve(trimmed)
      return
    }

    const action = current.onPrimary
    setQueue((prev) => prev.slice(1))
    if (action) action()
  }

  return (
    <NotificationContext.Provider
      value={{ notifySuccess, notifyError, notifyWarning, notifyInfo, confirmAction, promptInput, dismiss }}
    >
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
            <form className="lip-notify-card" onSubmit={handlePrimary}>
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

              {current.mode === 'prompt' && (
                <div className="lip-notify-input-wrap">
                  <input
                    type={current.inputType || 'text'}
                    className="lip-notify-input"
                    value={inputVal}
                    onChange={(e) => {
                      setInputVal(e.target.value)
                      if (inputErr) setInputErr(null)
                    }}
                    placeholder={current.placeholder}
                    autoFocus
                  />
                  {inputErr && <div className="lip-notify-input-err">{inputErr}</div>}
                </div>
              )}

              <div className={`lip-notify-actions ${current.secondaryLabel ? 'two-btn' : 'one-btn'}`}>
                <button
                  type="submit"
                  className="btn btn-primary lip-notify-btn"
                  autoFocus={current.mode !== 'prompt'}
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
            </form>
          </div>
        </div>
      )}
    </NotificationContext.Provider>
  )
}
