import { LogOut, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { PageShell } from '../components/PageShell'
import { Button } from '../components/ui/Button'
import { GlassCard } from '../components/ui/GlassCard'
import { useRoom } from '../hooks/useRoom'
import { isGone, leaveRoom, RoomError } from '../lib/rooms'
import { GamePage } from './GamePage'
import { LobbyPage } from './LobbyPage'

type RoomPageProps = {
  roomId: string
  onExit: () => void
}

/** Everyone in a room follows the server: its status decides which screen shows. */
export function RoomPage({ roomId, onExit }: RoomPageProps) {
  const { state, error, clockOffset, refresh } = useRoom(roomId)
  const [leaving, setLeaving] = useState(false)
  const [leaveFailed, setLeaveFailed] = useState(false)

  const gone =
    error && isGone(error) ? error : state?.room.status === 'closed' ? new RoomError('ROOM_CLOSED') : null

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

  const leave = async () => {
    setLeaving(true)
    setLeaveFailed(false)
    try {
      await leaveRoom(state.room.id)
      onExit()
    } catch {
      setLeaveFailed(true)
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
      {leaveFailed && (
        <p role="alert" className="text-sm text-accent-soft">
          Couldn't leave. Check your connection and try again.
        </p>
      )}

      {state.game && state.room.status !== 'lobby' ? (
        <GamePage state={state} game={state.game} clockOffset={clockOffset} refresh={refresh} />
      ) : (
        <LobbyPage state={state} refresh={refresh} />
      )}
    </PageShell>
  )
}
