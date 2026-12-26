import { Copy, Share2 } from 'lucide-react'
import { useState } from 'react'
import { Leaderboard } from '../components/Leaderboard'
import { PlayerGrid } from '../components/PlayerGrid'
import { Button } from '../components/ui/Button'
import { GameCard } from '../components/ui/GameCard'
import { GlassCard } from '../components/ui/GlassCard'
import { useAction } from '../hooks/useAction'
import { games } from '../lib/games'
import { MAX_PLAYERS, resetScores, startGame, type GameType, type RoomState } from '../lib/rooms'

type LobbyPageProps = {
  state: RoomState
  refresh: () => void
}

export function LobbyPage({ state, refresh }: LobbyPageProps) {
  const { room, players, me } = state
  const [notice, setNotice] = useState('')
  const [choice, setChoice] = useState<GameType>('emoji')
  const { busy, problem, run } = useAction(refresh)

  const isHost = players.some((player) => player.id === me && player.isHost)
  const hostName = players.find((player) => player.isHost)?.name
  const online = players.filter((player) => player.isConnected).length
  const hasScores = players.some((player) => player.score > 0)
  const inviteLink = `${window.location.origin}${window.location.pathname}?room=${room.code}`

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setNotice(done)
    } catch {
      setNotice(`Copy this: ${text}`)
    }
  }

  const share = async () => {
    if (!navigator.share) return copy(inviteLink, 'Invite link copied.')
    try {
      await navigator.share({ title: 'JingleBox', text: `Join my JingleBox room: ${room.code}`, url: inviteLink })
    } catch (cause) {
      if ((cause as Error).name !== 'AbortError') await copy(inviteLink, 'Invite link copied.')
    }
  }

  return (
    <>
      <GlassCard className="flex flex-col items-center gap-3 text-center">
        <h1 className="text-sm font-medium text-muted">Room code</h1>
        <p className="font-display text-4xl font-bold tracking-[0.2em] text-accent">{room.code}</p>
        <div className="flex w-full flex-wrap gap-3">
          <Button variant="secondary" size="sm" className="flex-1" onClick={() => copy(room.code, 'Code copied.')}>
            <Copy aria-hidden="true" className="size-4" />
            Copy code
          </Button>
          <Button size="sm" className="flex-1" onClick={share}>
            <Share2 aria-hidden="true" className="size-4" />
            Invite friends
          </Button>
        </div>
        <p role="status" className="text-sm break-all text-accent-soft empty:hidden">
          {notice}
        </p>
      </GlassCard>

      <section aria-labelledby="players-heading" className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 id="players-heading" className="font-display text-lg font-semibold">
            Players ({players.length}/{MAX_PLAYERS})
          </h2>
          <span className="text-sm text-muted">{online} online</span>
        </div>
        {/* Once anyone has points, the player list doubles as the leaderboard. */}
        {hasScores ? <Leaderboard players={players} me={me} /> : <PlayerGrid players={players} me={me} />}
      </section>

      <section aria-label="Games" className="flex flex-col gap-3">
        {games.map((game) => (
          <GameCard
            key={game.type}
            {...game}
            onSelect={isHost ? () => setChoice(game.type) : undefined}
            selected={choice === game.type}
          />
        ))}
      </section>

      {problem && (
        <p role="alert" className="text-center text-sm text-accent-soft">
          {problem}
        </p>
      )}

      {isHost ? (
        <div className="flex flex-col gap-3">
          <Button onClick={() => run(() => startGame(room.id, choice))} disabled={busy}>
            {busy ? 'One moment…' : 'Start Game'}
          </Button>
          {hasScores && (
            <Button variant="secondary" size="sm" onClick={() => run(() => resetScores(room.id))} disabled={busy}>
              Reset scores
            </Button>
          )}
        </div>
      ) : (
        <p className="text-center text-sm text-muted">Waiting for {hostName ?? 'the host'} to start a game.</p>
      )}
    </>
  )
}
