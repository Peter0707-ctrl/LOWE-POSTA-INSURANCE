import React, { useEffect, useState } from 'react'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
}

export const NetworkStatusBanner: React.FC<Props> = ({ lang }) => {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  )
  const [justReconnected, setJustReconnected] = useState(false)

  useEffect(() => {
    let timer: number | undefined

    const handleOffline = () => {
      setOnline(false)
      setJustReconnected(false)
    }

    const handleOnline = () => {
      setOnline(true)
      setJustReconnected(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setJustReconnected(false), 3500)
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
      window.clearTimeout(timer)
    }
  }, [])

  if (online && !justReconnected) return null

  return (
    <div
      className={`net-status-bar ${online ? 'reconnected' : 'offline'}`}
      role="status"
      aria-live="polite"
    >
      <span className="net-status-dot" aria-hidden="true" />
      <span>
        {online
          ? lang === 'sw'
            ? 'Mtandao umerudi — unaweza kuendelea na kazi.'
            : 'Back online — your connection has been restored.'
          : lang === 'sw'
          ? 'Hakuna muunganisho wa intaneti — inasubiri mtandao urudi...'
          : 'No internet connection — waiting to reconnect...'}
      </span>
    </div>
  )
}
