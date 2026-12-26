import { rankPlayers } from '../lib/ranking'
import type { Player } from '../lib/rooms'
import { Avatar } from './ui/Avatar'

type LeaderboardProps = {
  players: Player[]
  me: string
  /** Points from the round just closed, keyed by player id. */
  gained?: Record<string, string>
}

export function Leaderboard({ players, me, gained }: LeaderboardProps) {
  return (
    <ol className="flex flex-col gap-2">
      {rankPlayers(players).map(({ player, rank }) => (
        <li
          key={player.id}
          className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${player.id === me ? 'border-accent bg-surface-secondary' : 'border-glass-border bg-glass'}`}
        >
          <span className="w-6 shrink-0 text-center font-display font-bold text-accent">
            <span className="sr-only">Place </span>
            {rank}
          </span>
          <span aria-hidden="true" className={`shrink-0 ${player.isConnected ? '' : 'opacity-50'}`}>
            <Avatar name={player.name} isHost={player.isHost} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium break-words">{player.name}</span>
            <span className="block text-xs text-muted">
              {[player.isHost && 'Host', player.id === me && 'You', !player.isConnected && 'Offline']
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-semibold tabular-nums">{player.score} pts</span>
            {gained?.[player.id] && <span className="block text-xs text-accent-soft">{gained[player.id]}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}
