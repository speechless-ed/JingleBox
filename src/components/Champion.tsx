import { Trophy } from 'lucide-react'
import type { Player } from '../lib/rooms'
import { Snowfall } from './Snowfall'
import { GlassCard } from './ui/GlassCard'

/** The winner of the room's running total, shown when a game ends. */
export function Champion({ players, me }: { players: Player[]; me: string }) {
  const best = Math.max(0, ...players.map((player) => player.score))
  const winners = best > 0 ? players.filter((player) => player.score === best) : []
  const iWon = winners.some((player) => player.id === me)

  return (
    <>
      {/* Outside the card: its blur would trap the snow inside it. */}
      {winners.length > 0 && <Snowfall />}
      <GlassCard className="flex animate-rise flex-col items-center gap-2 py-8 text-center shadow-(--shadow-glow)">
        <p className="text-xs tracking-[0.16em] text-accent uppercase">Game over</p>
        {winners.length === 0 ? (
          <h2 className="font-display text-2xl font-bold">No points this time</h2>
        ) : (
          <>
            <Trophy aria-hidden="true" className="size-16 text-accent" strokeWidth={1.4} />
            <h2 className="font-display text-lg font-semibold">
              {winners.length > 1 ? 'Joint Christmas Champions' : 'Christmas Champion'}
            </h2>
            <p className="max-w-full font-display text-3xl font-bold break-words text-accent">
              {winners.map((player) => player.name).join(' & ')}
            </p>
            <p className="text-sm text-muted">
              {best} points{iWon && " · That's you!"}
            </p>
          </>
        )}
        <p className="text-xs text-muted">Totals count every game since the scores were last reset.</p>
      </GlassCard>
    </>
  )
}
