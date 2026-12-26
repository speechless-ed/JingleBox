import { Component, type ReactNode } from 'react'
import { PageShell } from './PageShell'
import { Button } from './ui/Button'
import { GlassCard } from './ui/GlassCard'

/** If a screen crashes, offer a reload instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <PageShell>
        <GlassCard className="flex flex-col gap-4 text-center">
          <p role="alert">Something went wrong. Your place in the room is saved.</p>
          <Button onClick={() => window.location.reload()}>Reload</Button>
        </GlassCard>
      </PageShell>
    )
  }
}
