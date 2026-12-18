import { Sparkles, X } from 'lucide-react'
import { useState } from 'react'

export function FreePromoBanner() {
  const [open, setOpen] = useState(true)
  if (!open) return null
  return (
    <div className="border-b border-line bg-accent/10">
      <div className="mx-auto flex max-w-[1500px] items-start gap-2.5 px-4 py-2.5 text-[13px] leading-relaxed text-ink-2 sm:items-center sm:px-6">
        <Sparkles size={15} className="mt-0.5 shrink-0 text-accent sm:mt-0" aria-hidden />
        <p className="flex-1 text-pretty">
          <b className="font-semibold text-ink">Free for now:</b> every layer, trade setup and timeframe is unlocked for everyone, no sign-up needed. Accounts and paid plans are coming later.
        </p>
        <button type="button" onClick={() => setOpen(false)} aria-label="Dismiss" className="-mr-2 -mt-1 grid size-9 shrink-0 place-items-center rounded-full text-subtle hover:bg-surface-strong hover:text-ink sm:mt-0">
          <X size={16} />
        </button>
      </div>
    </div>
  )
}
