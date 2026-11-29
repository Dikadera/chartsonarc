import { Component, type ReactNode } from 'react'

interface State {
  message: string | null
}

/** Shows a readable message instead of a blank page if something crashes on a device. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { message: null }

  static getDerivedStateFromError(error: unknown): State {
    return { message: error instanceof Error ? error.message : String(error) }
  }

  render() {
    if (this.state.message === null) return this.props.children
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div className="glass max-w-sm rounded-3xl p-6">
          <h1 className="display text-xl font-semibold text-ink">Something went wrong</h1>
          <p className="mt-2 text-sm text-muted">Reload the page to try again. If it keeps happening, send us this message:</p>
          <p className="mono mt-3 break-words rounded-xl bg-bg/50 p-3 text-xs text-subtle">{this.state.message.slice(0, 240)}</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-4 min-h-11 rounded-full bg-accent px-5 text-sm font-semibold text-bg">
            Reload
          </button>
        </div>
      </div>
    )
  }
}
