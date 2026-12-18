import { Sparkles } from 'lucide-react'
import { Logo } from './Logo'

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1500px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <Logo />
          <div className="leading-tight">
            <div className="display text-[17px] font-semibold text-ink">ChartsOnArc</div>
            <div className="hidden text-[11px] text-subtle sm:block">Smart money concepts for every trader</div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-up">
          <Sparkles size={14} aria-hidden />
          All features free
        </span>
      </div>
    </header>
  )
}
