import type { LucideIcon } from 'lucide-react'

type GameCardProps = {
  title: string
  description: string
  icon: LucideIcon
  tone: 'evergreen' | 'red'
}

const tones: Record<GameCardProps['tone'], string> = {
  evergreen: 'border-accent bg-surface shadow-(--shadow-glow)',
  red: 'border-glass-border bg-primary-strong shadow-(--shadow-card)',
}

export function GameCard({ title, description, icon: Icon, tone }: GameCardProps) {
  return (
    <article className={`flex items-center gap-4 rounded-xl border p-5 ${tones[tone]}`}>
      <Icon aria-hidden="true" className="size-10 shrink-0 text-accent-soft" strokeWidth={1.6} />
      <div>
        <h2 className="mb-1 font-display text-lg font-semibold">{title}</h2>
        <p className="text-sm text-fg/90">{description}</p>
      </div>
    </article>
  )
}
