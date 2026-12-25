import { Copy, LogOut, Megaphone, Share2, Smile, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { PageShell } from '../components/PageShell'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { GameCard } from '../components/ui/GameCard'
import { GlassCard } from '../components/ui/GlassCard'
import { useRoom } from '../hooks/useRoom'
import { leaveRoom, MAX_PLAYERS, RoomError } from '../lib/rooms'

type LobbyPageProps = {
  roomId: string
  onExit: () => void
}

export function LobbyPage({ roomId, onExit }: LobbyPageProps) {
  const { state, error } = useRoom(roomId)
  const [notice, setNotice] = useState('')
  const [leaving, setLeaving] = useState(false)

  const gone =
    error?.code === 'NOT_IN_ROOM' ? error : state?.room.status === 'closed' ? new RoomError('ROOM_CLOSED') : null

  if (gone || !state) {
    const problem = gone ?? error
    return (
      <PageShell>
        <GlassCard className="flex flex-col gap-4 text-center">
          <p role="status">{problem?.message ?? 'Loading your room…'}</p>
          {problem && (
            <Button variant="secondary" onClick={onExit}>
              Back to home
            </Button>
          )}
        </GlassCard>
      </PageShell>
    )
  }

  const { room, players, me } = state
  const isHost = players.some((player) => player.id === me && player.isHost)
  const online = players.filter((player) => player.isConnected).length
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

  const leave = async () => {
    setLeaving(true)
    try {
      await leaveRoom(room.id)
      onExit()
    } catch {
      setNotice("Couldn't leave. Check your connection and try again.")
      setLeaving(false)
    }
  }

  return (
    <PageShell
      action={
        <Button variant="secondary" size="sm" onClick={leave} disabled={leaving}>
          <LogOut aria-hidden="true" className="size-4" />
          Leave
        </Button>
      }
    >
      {error && (
        <p role="status" className="flex items-center gap-2 rounded-md border border-accent px-4 py-3 text-sm">
          <WifiOff aria-hidden="true" className="size-4" />
          Reconnecting…
        </p>
      )}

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
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Games" className="flex flex-col gap-3">
        <GameCard tone="evergreen" icon={Smile} title="Guess the Emoji" description="Eight questions, 20 seconds each." />
        <GameCard tone="red" icon={Megaphone} title="Christmas Hot Takes" description="Eight votes, two choices each." />
      </section>

      {isHost ? (
        <div className="flex flex-col gap-2">
          <Button disabled>Start Game</Button>
          <p className="text-center text-sm text-muted">Games can be started in the next update.</p>
        </div>
      ) : (
        <p className="text-center text-sm text-muted">Waiting for the host to start a game.</p>
      )}
    </PageShell>
  )
}
