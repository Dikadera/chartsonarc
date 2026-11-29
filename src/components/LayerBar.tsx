import { LAYERS, type LayerKey } from '@/lib/layers'

interface Props {
  active: ReadonlySet<LayerKey>
  onToggle: (key: LayerKey) => void
}

export function LayerBar({ active, onToggle }: Props) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0" role="group" aria-label="Chart layers">
      {LAYERS.map((layer) => {
        const on = active.has(layer.key)
        return (
          <button
            key={layer.key}
            type="button"
            title={layer.hint}
            aria-pressed={on}
            onClick={() => onToggle(layer.key)}
            className={`inline-flex min-h-9 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition active:scale-[0.97] ${
              on ? 'border-accent/60 bg-accent/15 text-ink' : 'border-line text-muted hover:bg-surface-strong hover:text-ink'
            }`}
          >
            {layer.label}
          </button>
        )
      })}
    </div>
  )
}
