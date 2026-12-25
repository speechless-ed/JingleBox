import { Crown } from 'lucide-react'

type AvatarProps = { name: string; isHost?: boolean }

export function Avatar({ name, isHost = false }: AvatarProps) {
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? '?'

  return (
    <span className="relative inline-flex">
      <span
        role="img"
        aria-label={isHost ? `${name}, host` : name}
        className={`flex size-12 items-center justify-center rounded-full border-2 bg-surface-secondary font-display text-lg font-semibold ${isHost ? 'border-accent shadow-(--shadow-glow)' : 'border-glass-border'}`}
      >
        {initial}
      </span>
      {isHost && <Crown aria-hidden="true" className="absolute -top-3 left-1/2 size-5 -translate-x-1/2 fill-accent text-accent" />}
    </span>
  )
}
