import { NavSection } from '../pages/DashboardView'

export const ROLE_SECTIONS: Record<string, NavSection[]> = {
  posta_branch: [
    'dashboard',
    'shipments',
    'handover_desk',
    'quote_calc',
    'policies',
    'claims',
    'sms_log',
    'verify',
    'account',
  ],
  posta_admin: [
    'dashboard',
    'shipments',
    'handover_desk',
    'quote_calc',
    'policies',
    'claims',
    'evidence',
    'analytics',
    'settlement',
    'sms_log',
    'users',
    'integrations',
    'audit',
    'verify',
    'account',
  ],
  lowe_ops: [
    'dashboard',
    'shipments',
    'handover_desk',
    'quote_calc',
    'policies',
    'payments',
    'claims',
    'sms_log',
    'verify',
    'account',
  ],
  underwriter: [
    'dashboard',
    'underwriting',
    'quote_calc',
    'policies',
    'payments',
    'admin',
    'verify',
    'account',
  ],
  senior_underwriter: [
    'dashboard',
    'underwriting',
    'quote_calc',
    'policies',
    'payments',
    'claims',
    'evidence',
    'analytics',
    'admin',
    'audit',
    'verify',
    'account',
  ],
  finance: [
    'dashboard',
    'payments',
    'policies',
    'settlement',
    'analytics',
    'admin',
    'audit',
    'verify',
    'account',
  ],
  claims_officer: [
    'dashboard',
    'claims',
    'evidence',
    'policies',
    'sms_log',
    'verify',
    'account',
  ],
  auditor: [
    'dashboard',
    'analytics',
    'policies',
    'settlement',
    'audit',
    'verify',
    'account',
  ],
  lowe_admin: [
    'dashboard',
    'underwriting',
    'quote_calc',
    'payments',
    'policies',
    'settlement',
    'claims',
    'evidence',
    'analytics',
    'sms_log',
    'admin',
    'users',
    'integrations',
    'audit',
    'verify',
    'account',
  ],
  super_admin: [
    'dashboard',
    'shipments',
    'handover_desk',
    'quote_calc',
    'underwriting',
    'payments',
    'policies',
    'settlement',
    'claims',
    'evidence',
    'analytics',
    'sms_log',
    'admin',
    'users',
    'integrations',
    'audit',
    'verify',
    'account',
  ],
  sys_admin: [
    'dashboard',
    'shipments',
    'handover_desk',
    'quote_calc',
    'underwriting',
    'payments',
    'policies',
    'settlement',
    'claims',
    'evidence',
    'analytics',
    'sms_log',
    'admin',
    'users',
    'integrations',
    'audit',
    'verify',
    'account',
  ],
}

export function getAllowedSections(role?: string | null): NavSection[] {
  if (!role) return ['dashboard', 'verify', 'account']
  return ROLE_SECTIONS[role] || ['dashboard', 'verify', 'account']
}

export function canAccessSection(role: string | undefined | null, section: NavSection): boolean {
  return getAllowedSections(role).includes(section)
}

export const rbac = {
  canCreateShipment: (role: string) =>
    ['posta_branch', 'posta_admin', 'lowe_ops', 'super_admin', 'sys_admin'].includes(role),
  canUnderwrite: (role: string) =>
    ['underwriter', 'senior_underwriter', 'lowe_admin', 'super_admin', 'sys_admin'].includes(role),
  canRecordPayment: (role: string) =>
    ['finance', 'posta_branch', 'posta_admin', 'lowe_ops', 'lowe_admin', 'super_admin', 'sys_admin'].includes(
      role
    ),
  canReconcilePayment: (role: string) =>
    ['finance', 'lowe_admin', 'super_admin', 'sys_admin'].includes(role),
  canIssueCertificate: (role: string) =>
    ['finance', 'underwriter', 'senior_underwriter', 'lowe_ops', 'lowe_admin', 'super_admin', 'sys_admin'].includes(
      role
    ),
  canCancelPolicy: (role: string) =>
    ['lowe_admin', 'super_admin', 'sys_admin', 'senior_underwriter', 'underwriter', 'finance'].includes(role),
  canAssessClaim: (role: string) =>
    ['claims_officer', 'senior_underwriter', 'lowe_admin', 'super_admin', 'sys_admin'].includes(role),
  canProposeTariff: (role: string) =>
    ['lowe_admin', 'super_admin', 'sys_admin', 'senior_underwriter', 'underwriter'].includes(role),
  canDecideMakerChecker: (role: string) =>
    ['lowe_admin', 'super_admin', 'sys_admin', 'senior_underwriter', 'finance'].includes(role),
  canViewAudit: (role: string) =>
    [
      'auditor',
      'lowe_admin',
      'super_admin',
      'sys_admin',
      'senior_underwriter',
      'finance',
      'underwriter',
      'claims_officer',
    ].includes(role),
  canManageUsers: (role: string) =>
    ['posta_admin', 'lowe_admin', 'super_admin', 'sys_admin'].includes(role),
  isSuperAdmin: (role: string) => ['super_admin', 'sys_admin'].includes(role),
}
