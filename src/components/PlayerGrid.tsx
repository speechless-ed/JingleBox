import type { Player } from '../lib/rooms'
import { Avatar } from './ui/Avatar'

type PlayerGridProps = {
  players: Player[]
  me: string
  /** A short line about this round, keyed by player id. */
  notes?: Record<string, string>
}

export function PlayerGrid({ players, me, notes }: PlayerGridProps) {
  const showScores = players.some((player) => player.score > 0)

  return (
    <ul className="grid grid-cols-3 gap-x-2 gap-y-5">
      {players.map((player) => (
        <li key={player.id} className="flex min-w-0 flex-col items-center gap-1 text-center">
          <span aria-hidden="true" className={player.isConnected ? '' : 'opacity-50'}>
            <Avatar name={player.name} isHost={player.isHost} />
          </span>
          <span className="w-full text-sm font-medium break-words">{player.name}</span>
          <span className="text-xs text-muted">
            {[player.isHost && 'Host', player.id === me && 'You', !player.isConnected && 'Offline']
              .filter(Boolean)
              .join(' · ')}
          </span>
          {showScores && <span className="text-xs font-semibold text-accent">{player.score} pts</span>}
          {notes?.[player.id] && <span className="text-xs text-accent-soft">{notes[player.id]}</span>}
        </li>
      ))}
    </ul>
  )
}
