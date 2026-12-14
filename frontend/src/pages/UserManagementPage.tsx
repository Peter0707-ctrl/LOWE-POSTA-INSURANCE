import React, { useEffect, useState } from 'react'
import { api, fmtTzs, ManagedUserOut, RoleCatalogItem, UserSummary } from '../api/client'
import { PlusIcon, XIcon } from '../components/Icons'
import { useNotify } from '../components/NotificationProvider'
import { rbac } from '../config/rbac'
import { ALL_POSTA_BRANCHES } from '../data/postaBranches'
import { Lang } from '../i18n/translations'

interface Props {
  lang: Lang
  currentUser: UserSummary
}

export const UserManagementPage: React.FC<Props> = ({ lang, currentUser }) => {
  const { notifySuccess, notifyError, promptInput } = useNotify()
  const [users, setUsers] = useState<ManagedUserOut[]>([])
  const [assignableRoles, setAssignableRoles] = useState<RoleCatalogItem[]>([])
  const [allRoles, setAllRoles] = useState<RoleCatalogItem[]>([])
  const [portalFilter, setPortalFilter] = useState('')
  const [searchQ, setSearchQ] = useState('')

  // Modals
  const [showCreate, setShowCreate] = useState(false)
  const [editingUser, setEditingUser] = useState<ManagedUserOut | null>(null)

  // Create form
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('Password123!')
  const [role, setRole] = useState('')
  const [branchName, setBranchName] = useState('')
  const [maxLimit, setMaxLimit] = useState('')

  // Edit form
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editRole, setEditRole] = useState('')
  const [editBranch, setEditBranch] = useState('')
  const [editLimit, setEditLimit] = useState('')

  const isSuper = rbac.isSuperAdmin(currentUser.role)
  const isPostaAdmin = currentUser.role === 'posta_admin'

  const loadData = async () => {
    try {
      const [uList, matrix] = await Promise.all([
        api.listManagedUsers(isSuper && portalFilter ? portalFilter : undefined),
        api.getRolesMatrix(),
      ])
      setUsers(uList)
      setAssignableRoles(matrix.assignable_roles)
      setAllRoles(matrix.all_roles)
      if (!role && matrix.assignable_roles.length > 0) {
        setRole(matrix.assignable_roles[0].role)
      }
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kupakia Watumiaji' : 'Could Not Load Users' })
    }
  }

  useEffect(() => {
    loadData()
  }, [currentUser.username, portalFilter])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const created = await api.createManagedUser({
        username,
        full_name: fullName,
        email,
        password,
        role,
        branch_name: branchName || null,
        delegated_max_value_tzs: maxLimit ? Number(maxLimit) : null,
      })
      notifySuccess(
        lang === 'sw'
          ? `Akaunti ya '${created.full_name}' (${created.role}) imetengenezwa na sasa anaweza kuingia.`
          : `Account for '${created.full_name}' (${created.role}) created. They can now sign in.`,
        { title: lang === 'sw' ? 'Mtumiaji Amesajiliwa' : 'User Account Created', refCode: `@${created.username}` }
      )
      setUsername('')
      setFullName('')
      setEmail('')
      setPassword('Password123!')
      setBranchName('')
      setMaxLimit('')
      setShowCreate(false)
      await loadData()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Usajili Umeshindikana' : 'Could Not Create Account' })
    }
  }

  const openEdit = (u: ManagedUserOut) => {
    setEditingUser(u)
    setEditName(u.full_name)
    setEditEmail(u.email)
    setEditRole(u.role)
    setEditBranch(u.branch_name || '')
    setEditLimit(u.delegated_max_value_tzs ? String(u.delegated_max_value_tzs) : '')
  }

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingUser) return
    try {
      const updated = await api.updateManagedUser(editingUser.id, {
        full_name: editName,
        email: editEmail,
        role: editRole,
        branch_name: editBranch,
        delegated_max_value_tzs: editLimit ? Number(editLimit) : 0,
      })
      notifySuccess(
        lang === 'sw'
          ? `Mabadiliko ya akaunti ya @${updated.username} yamehifadhiwa.`
          : `Changes saved for @${updated.username}.`,
        { title: lang === 'sw' ? 'Akaunti Imesasishwa' : 'Account Updated', refCode: `@${updated.username}` }
      )
      setEditingUser(null)
      await loadData()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kuhifadhi' : 'Update Failed' })
    }
  }

  const handleToggleActive = async (u: ManagedUserOut) => {
    try {
      const updated = await api.updateManagedUser(u.id, { is_active: !u.is_active })
      notifySuccess(
        lang === 'sw'
          ? `Akaunti ya @${updated.username} sasa ${updated.is_active ? 'imewashwa (Active)' : 'imezimwa (Inactive)'}.`
          : `Account @${updated.username} is now ${updated.is_active ? 'Active' : 'Inactive'}.`,
        { title: lang === 'sw' ? 'Hali ya Akaunti Imebadilishwa' : 'Account Status Updated', refCode: `@${updated.username}` }
      )
      await loadData()
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kubadili Hali' : 'Status Update Failed' })
    }
  }

  const handleResetPassword = async (u: ManagedUserOut) => {
    const nextPw = await promptInput({
      title: lang === 'sw' ? 'Weka Nenosiri Jipya' : 'Reset Staff Password',
      message:
        lang === 'sw'
          ? `Weka nenosiri jipya kwa mtumiaji ${u.full_name} (angalau herufi 8).`
          : `Enter a new password for ${u.full_name} (minimum 8 characters).`,
      refCode: `@${u.username}`,
      defaultValue: 'Password123!',
      placeholder: lang === 'sw' ? 'Angalau herufi 8' : 'Minimum 8 characters',
      minLength: 8,
      minLengthMessage: lang === 'sw' ? 'Nenosiri liwe na angalau herufi 8.' : 'Password must be at least 8 characters long.',
      confirmLabel: lang === 'sw' ? 'Badili Nenosiri' : 'Reset Password',
    })
    if (!nextPw) return
    try {
      await api.adminResetPassword(u.id, nextPw)
      notifySuccess(
        lang === 'sw'
          ? `Nenosiri jipya limewekwa kwa @${u.username}.`
          : `Password has been reset for @${u.username}.`,
        { title: lang === 'sw' ? 'Nenosiri Limebadilishwa' : 'Password Reset', refCode: `@${u.username}` }
      )
    } catch (err) {
      notifyError(err, { title: lang === 'sw' ? 'Imeshindwa Kubadili Nenosiri' : 'Password Reset Failed' })
    }
  }

  const filtered = users.filter((u) => {
    if (!searchQ.trim()) return true
    const q = searchQ.toLowerCase()
    return (
      u.username.toLowerCase().includes(q) ||
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      (u.branch_name || '').toLowerCase().includes(q)
    )
  })

  const activeCount = users.filter((u) => u.is_active).length
  const postaCount = users.filter((u) => u.portal === 'posta').length
  const loweCount = users.filter((u) => u.portal === 'lowe').length
  const uniqueBranches = new Set(users.map((u) => u.branch_name).filter(Boolean)).size

  const addLabel = isPostaAdmin
    ? lang === 'sw'
      ? 'Ongeza Mtumishi wa POSTA'
      : 'Add POSTA Staff'
    : isSuper
    ? lang === 'sw'
      ? 'Ongeza Mtumiaji'
      : 'Add System User'
    : lang === 'sw'
    ? 'Ongeza Mtumishi wa LÖWE'
    : 'Add LÖWE Staff'

  return (
    <div>
      {/* Scoped KPIs */}
      <div className="kpi-grid section">
        <div className="kpi-card">
          <div className="kpi-label">
            {isPostaAdmin ? 'POSTA Staff' : isSuper ? 'Total System Users' : 'LÖWE Staff'}
          </div>
          <div className="kpi-num">{users.length}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Active Accounts</div>
          <div className="kpi-num">{activeCount}</div>
        </div>
        {isSuper ? (
          <>
            <div className="kpi-card">
              <div className="kpi-label">POSTA Users</div>
              <div className="kpi-num">{postaCount}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">LÖWE Users</div>
              <div className="kpi-num">{loweCount}</div>
            </div>
          </>
        ) : (
          <>
            <div className="kpi-card">
              <div className="kpi-label">Branches / Units</div>
              <div className="kpi-num">{uniqueBranches}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Assignable Roles</div>
              <div className="kpi-num">{assignableRoles.length}</div>
            </div>
          </>
        )}
      </div>

      {/* Toolbar */}
      <div className="toolbar-row">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
          <input
            style={{ maxWidth: 280 }}
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search name, username, branch, role..."
          />
          {isSuper && (
            <select
              style={{ width: 170 }}
              value={portalFilter}
              onChange={(e) => setPortalFilter(e.target.value)}
            >
              <option value="">All Portals</option>
              <option value="posta">POSTA Portal</option>
              <option value="lowe">LÖWE Portal</option>
              <option value="both">Super Admin</option>
            </select>
          )}
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <PlusIcon size={15} /> {addLabel}
        </button>
      </div>

      {/* Staff Table */}
      <div className="card section">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Staff Member</th>
                <th>Role &amp; Portal</th>
                <th>Branch / Unit</th>
                <th>Status / MFA</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.full_name}</strong>
                    <div className="muted mono">
                      @{u.username} · {u.email}
                    </div>
                  </td>
                  <td>
                    <span className="pill">{u.role.replace('_', ' ')}</span>{' '}
                    <span className="muted mono">{u.portal.toUpperCase()}</span>
                    {u.delegated_max_value_tzs ? (
                      <div className="muted mono">Limit: TZS {fmtTzs(u.delegated_max_value_tzs)}</div>
                    ) : null}
                  </td>
                  <td>{u.branch_name || '—'}</td>
                  <td>
                    <span className={`pill ${u.is_active ? 'Active' : 'Declined'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>{' '}
                    {u.mfa_enabled && <span className="pill">MFA</span>}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => openEdit(u)}>
                        Edit
                      </button>
                      <button className="btn btn-outline btn-sm" onClick={() => handleResetPassword(u)}>
                        Reset PW
                      </button>
                      {u.id !== currentUser.id && (
                        <button
                          className="btn btn-danger-outline btn-sm"
                          onClick={() => handleToggleActive(u)}
                        >
                          {u.is_active ? 'Disable' : 'Enable'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    No users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Roles & Duties Matrix (All roles for Super Admin; scoped roles for POSTA/LÖWE Admin) */}
      <div className="card">
        <h2>{isSuper ? 'All System Roles & Responsibilities' : 'Managed Roles & Responsibilities'}</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Role</th>
                <th>Portal</th>
                <th>Title</th>
                <th>Responsibilities &amp; Scope</th>
              </tr>
            </thead>
            <tbody>
              {allRoles.map((r) => (
                <tr key={r.role}>
                  <td className="mono">
                    <span className="pill">{r.role}</span>
                  </td>
                  <td className="mono">{r.portal.toUpperCase()}</td>
                  <td>
                    <strong>{r.title}</strong>
                  </td>
                  <td className="muted">{r.duties}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)}>
          <div className="modal-card" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{addLabel}</h2>
              <button className="icon-close-btn" onClick={() => setShowCreate(false)}>
                <XIcon />
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="form-grid">
                <div className="field">
                  <label>Username *</label>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. posta_mwanza"
                    required
                  />
                </div>
                <div className="field">
                  <label>Role *</label>
                  <select value={role} onChange={(e) => setRole(e.target.value)} required>
                    {assignableRoles.map((r) => (
                      <option key={r.role} value={r.role}>
                        {r.title} ({r.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field full">
                  <label>Full Name *</label>
                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                </div>
                <div className="field">
                  <label>Email *</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="field">
                  <label>Branch / Department</label>
                  <input
                    list="lipcams-user-branches"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder={isPostaAdmin ? 'Select POSTA branch (Tanzania / Zanzibar)' : 'e.g. LÖWE Underwriting or POSTA branch'}
                  />
                  <datalist id="lipcams-user-branches">
                    {ALL_POSTA_BRANCHES.map((br) => (
                      <option key={br} value={br} />
                    ))}
                  </datalist>
                </div>
                <div className="field">
                  <label>Initial Password *</label>
                  <input
                    type="password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                {!isPostaAdmin && (
                  <div className="field">
                    <label>Custom Authority Limit (TZS, optional)</label>
                    <input
                      type="number"
                      min="0"
                      value={maxLimit}
                      onChange={(e) => setMaxLimit(e.target.value)}
                      placeholder="Leave empty for role default"
                    />
                  </div>
                )}
              </div>
              <div className="actions" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-outline" type="button" onClick={() => setShowCreate(false)}>
                  Cancel
                </button>
                <button className="btn btn-primary" type="submit">
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div className="modal-backdrop" onClick={() => setEditingUser(null)}>
          <div className="modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Edit @{editingUser.username}</h2>
              <button className="icon-close-btn" onClick={() => setEditingUser(null)}>
                <XIcon />
              </button>
            </div>
            <form onSubmit={handleEditSave}>
              <div className="form-grid">
                <div className="field full">
                  <label>Full Name *</label>
                  <input value={editName} onChange={(e) => setEditName(e.target.value)} required />
                </div>
                <div className="field">
                  <label>Email *</label>
                  <input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} required />
                </div>
                <div className="field">
                  <label>Role *</label>
                  <select value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                    {assignableRoles.map((r) => (
                      <option key={r.role} value={r.role}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Branch / Unit</label>
                  <input
                    list="lipcams-user-branches-edit"
                    value={editBranch}
                    onChange={(e) => setEditBranch(e.target.value)}
                  />
                  <datalist id="lipcams-user-branches-edit">
                    {ALL_POSTA_BRANCHES.map((br) => (
                      <option key={br} value={br} />
                    ))}
                  </datalist>
                </div>
                {!isPostaAdmin && (
                  <div className="field">
                    <label>Authority Limit Override (TZS)</label>
                    <input
                      type="number"
                      min="0"
                      value={editLimit}
                      onChange={(e) => setEditLimit(e.target.value)}
                    />
                  </div>
                )}
              </div>
              <div className="actions" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-outline" type="button" onClick={() => setEditingUser(null)}>
                  Cancel
                </button>
                <button className="btn btn-primary" type="submit">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
