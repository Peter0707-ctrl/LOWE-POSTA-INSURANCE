import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { NotificationProvider } from '../components/NotificationProvider'
import { LoginPage } from '../pages/LoginPage'

describe('LoginPage (Sample 5 Atelier UI)', () => {
  it('renders clean sign-in form without 15-minute idle text or vendor leaks', async () => {
    vi.spyOn(api, 'demoPersonas').mockResolvedValue({
      demo_mode: false,
      personas: [],
      turnstile_site_key: '',
    })

    const onOpenTrack = vi.fn()
    const onOpenVerify = vi.fn()

    render(
      <NotificationProvider lang="en">
        <LoginPage
          lang="en"
          onAuthenticated={vi.fn()}
          onOpenVerify={onOpenVerify}
          onOpenTrack={onOpenTrack}
        />
      </NotificationProvider>
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Sign in to continue/i })).toBeInTheDocument()
    })

    const bodyText = document.body.textContent || ''
    expect(bodyText.toLowerCase()).not.toContain('15 minutes')
    expect(bodyText.toLowerCase()).not.toContain('azampay')
    expect(bodyText.toLowerCase()).not.toContain('cloudflare')

    fireEvent.click(screen.getByRole('button', { name: /Track Parcel/i }))
    expect(onOpenTrack).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: /Verify Policy/i }))
    expect(onOpenVerify).toHaveBeenCalledTimes(1)
  })
})
