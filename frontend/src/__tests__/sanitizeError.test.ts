import { describe, expect, it } from 'vitest'
import { ApiError, sanitizeError } from '../api/client'

describe('sanitizeError', () => {
  it('masks 5xx and raw database/vendor details in English', () => {
    const out = sanitizeError(new ApiError('psycopg2 OperationalError: AzamPay timeout', 502), 'en')
    expect(out.title).toBe('Something Went Wrong')
    expect(out.message.toLowerCase()).not.toContain('azampay')
    expect(out.message.toLowerCase()).not.toContain('psycopg')
  })

  it('masks network/timeout errors cleanly in Swahili', () => {
    const net = sanitizeError(new ApiError('Failed to fetch', 0), 'sw')
    expect(net.title).toBe('Muunganisho Umekatika')

    const timeout = sanitizeError(new ApiError('Request timed out', 0), 'sw')
    expect(timeout.title).toBe('Mtandao Uko Polepole')
  })

  it('preserves safe validation messages while masking raw traces', () => {
    const safe = sanitizeError(new ApiError('Invalid username or password', 401), 'en')
    expect(safe.message).toBe('Invalid username or password')

    const rawTrace = sanitizeError(new Error('Traceback (most recent call last): FastAPI ValueError'), 'en')
    expect(rawTrace.message).not.toContain('FastAPI')
    expect(rawTrace.message).not.toContain('Traceback')
  })
})
