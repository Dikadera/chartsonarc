import { ArrowLeft, Loader2, RefreshCw, Search, Shield, ShieldAlert, Users } from 'lucide-react'
import { collection, getDocs, orderBy, query, type Timestamp } from 'firebase/firestore'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth, type UserProfile } from '@/context/AuthContext'
import { db } from '@/lib/firebase'

interface AdminPageProps {
  onBack: () => void
}

function formatDate(ts: unknown): string {
  if (!ts) return '—'
  if (typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate().toLocaleString()
  }
  return '—'
}

export function AdminPage({ onBack }: AdminPageProps) {
  const { user, isAdmin, loading: authLoading } = useAuth()
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  const loadUsers = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'))
      const snap = await getDocs(q)
      setUsers(snap.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id })))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  useEffect(() => {
    if (!authLoading) {
      void loadUsers()
    }
  }, [authLoading, loadUsers])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        (u.email ?? '').toLowerCase().includes(q) ||
        (u.displayName ?? '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q),
    )
  }, [users, search])

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-2 text-sm text-subtle hover:text-ink"
      >
        <ArrowLeft size={16} aria-hidden />
        Back to charts
      </button>

      {authLoading ? (
        <div className="glass flex items-center justify-center rounded-3xl p-12 text-sm text-subtle">
          <Loader2 size={18} className="mr-2 animate-spin" aria-hidden />
          Checking permissions...
        </div>
      ) : !user || !isAdmin ? (
        <div className="glass rounded-3xl p-8 text-center">
          <ShieldAlert size={32} className="mx-auto text-down" aria-hidden />
          <h1 className="display mt-3 text-xl font-semibold text-ink">Admin access required</h1>
          <p className="mt-2 text-sm text-subtle">
            {!user
              ? 'Please sign in with an admin account to view registered users.'
              : `Your account (${user.email ?? user.uid}) does not have the admin role in Firestore (database: smc1).`}
          </p>
        </div>
      ) : (
        <div className="glass rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-up/15 text-up">
                <Shield size={20} aria-hidden />
              </div>
              <div>
                <h1 className="display text-xl font-semibold text-ink">Admin Dashboard</h1>
                <p className="text-xs text-subtle">
                  Database: <span className="font-mono text-ink">smc1</span> · {users.length} registered{' '}
                  {users.length === 1 ? 'user' : 'users'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" aria-hidden />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search email or name..."
                  className="rounded-xl border border-line bg-bg/60 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-subtle/60 focus:border-up focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={loadUsers}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-surface-strong disabled:opacity-50"
              >
                <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden />
                Refresh
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-down/30 bg-down/10 px-4 py-3 text-sm text-down">
              {error}
            </div>
          )}

          <div className="mt-6 overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-12 text-sm text-subtle">
                <Loader2 size={18} className="mr-2 animate-spin" aria-hidden />
                Loading users...
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-12 text-center text-sm text-subtle">
                <Users size={24} className="mx-auto mb-2 opacity-60" aria-hidden />
                No users found.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase tracking-wider text-subtle">
                    <th className="pb-3 pr-4 font-medium">User</th>
                    <th className="pb-3 pr-4 font-medium">Provider</th>
                    <th className="pb-3 pr-4 font-medium">Role</th>
                    <th className="pb-3 pr-4 font-medium">Created</th>
                    <th className="pb-3 font-medium">Last Login</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {filtered.map((u) => (
                    <tr key={u.uid} className="hover:bg-surface/40">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-ink">{u.displayName || 'Unnamed user'}</div>
                        <div className="text-xs text-subtle">{u.email || u.uid}</div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-subtle">{u.provider || '—'}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            u.role === 'admin'
                              ? 'bg-up/15 text-up'
                              : 'bg-surface-strong text-subtle'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs text-subtle">{formatDate(u.createdAt)}</td>
                      <td className="py-3 text-xs text-subtle">{formatDate(u.lastLoginAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

