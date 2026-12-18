import { LogOut, Shield, Sparkles, UserPlus } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { Logo } from './Logo'

export type AppView = 'charts' | 'auth' | 'admin'

interface HeaderProps {
  view: AppView
  onNavigate: (view: AppView) => void
}

export function Header({ view, onNavigate }: HeaderProps) {
  const { user, isAdmin, signOut } = useAuth()

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1500px] items-center justify-between gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('charts')}
          className="flex items-center gap-2.5 text-left"
        >
          <Logo />
          <div className="leading-tight">
            <div className="display text-[17px] font-semibold text-ink">SMC Rage</div>
            <div className="hidden text-[11px] text-subtle sm:block">Smart money concepts for every trader</div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-up sm:inline-flex">
            <Sparkles size={14} aria-hidden />
            All features free
          </span>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate(view === 'admin' ? 'charts' : 'admin')}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                view === 'admin'
                  ? 'border-up bg-up/15 text-up'
                  : 'border-line bg-surface text-ink hover:bg-surface-strong'
              }`}
            >
              <Shield size={14} aria-hidden />
              Admin
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <span className="hidden max-w-[160px] truncate text-xs text-subtle md:inline">
                {user.displayName || user.email}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-strong"
              >
                <LogOut size={14} aria-hidden />
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="inline-flex items-center gap-1.5 rounded-full bg-up px-3.5 py-1.5 text-xs font-semibold text-bg transition hover:opacity-90"
            >
              <UserPlus size={14} aria-hidden />
              Sign up
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
