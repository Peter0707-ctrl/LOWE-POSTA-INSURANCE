import { describe, expect, it } from 'vitest'
import { canAccessSection, getAllowedSections, rbac } from '../config/rbac'

describe('rbac permissions', () => {
  it('restricts POSTA branch officer away from underwriting decisions and user admin', () => {
    expect(rbac.canCreateShipment('posta_branch')).toBe(true)
    expect(rbac.canUnderwrite('posta_branch')).toBe(false)
    expect(rbac.canReconcilePayment('posta_branch')).toBe(false)
    expect(rbac.canManageUsers('posta_branch')).toBe(false)
    expect(canAccessSection('posta_branch', 'shipments')).toBe(true)
    expect(canAccessSection('posta_branch', 'underwriting')).toBe(false)
  })

  it('grants finance reconciliation and settlement without underwriting permissions', () => {
    expect(rbac.canReconcilePayment('finance')).toBe(true)
    expect(rbac.canIssueCertificate('finance')).toBe(true)
    expect(rbac.canUnderwrite('finance')).toBe(false)
    expect(canAccessSection('finance', 'settlement')).toBe(true)
  })

  it('falls back safely when role is unknown or null', () => {
    expect(getAllowedSections(null)).toEqual(['dashboard', 'track', 'verify', 'account'])
    expect(canAccessSection(undefined, 'admin')).toBe(false)
  })
})
