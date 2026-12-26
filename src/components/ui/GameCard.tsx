import { CircleCheck, type LucideIcon } from 'lucide-react'

type GameCardProps = {
  title: string
  description: string
  icon: LucideIcon
  tone: 'evergreen' | 'red'
  /** Pass onSelect to make the card a choice the host can press. */
  onSelect?: () => void
  selected?: boolean
}

const tones: Record<GameCardProps['tone'], string> = {
  evergreen: 'border-accent bg-surface shadow-(--shadow-glow)',
  red: 'border-glass-border bg-primary-strong shadow-(--shadow-card)',
}

export function GameCard({ title, description, icon: Icon, tone, onSelect, selected = false }: GameCardProps) {
  const className = `flex w-full items-center gap-4 rounded-xl border p-5 text-left ${tones[tone]}`
  const icon = <Icon aria-hidden="true" className="size-10 shrink-0 text-accent-soft" strokeWidth={1.6} />

  if (!onSelect) {
    return (
      <article className={className}>
        {icon}
        <div>
          <h2 className="mb-1 font-display text-lg font-semibold">{title}</h2>
          <p className="text-sm text-fg/90">{description}</p>
        </div>
      </article>
    )
  }

  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`${className} cursor-pointer ${selected ? 'ring-3 ring-accent-soft' : 'opacity-80'}`}
    >
      {icon}
      <span className="flex-1">
        <span className="mb-1 block font-display text-lg font-semibold">{title}</span>
        <span className="block text-sm text-fg/90">{description}</span>
      </span>
      {selected && <CircleCheck aria-hidden="true" className="size-6 shrink-0 text-accent-soft" />}
    </button>
  )
}
