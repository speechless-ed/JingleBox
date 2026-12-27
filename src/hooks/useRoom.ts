import { useCallback, useEffect, useRef, useState } from 'react'
import { getRoomState, isGone, subscribeToRoom, toRoomError, type RoomError, type RoomState } from '../lib/rooms'

const LOBBY_REFRESH_MS = 5000
const GAME_REFRESH_MS = 2000

/** The database is the source of truth: live events and the timer both just re-read it. */
export function useRoom(roomId: string) {
  const [state, setState] = useState<RoomState | null>(null)
  const [error, setError] = useState<RoomError | null>(null)
  // How far this phone's clock is from the server's, so every countdown agrees.
  const [clockOffset, setClockOffset] = useState(0)
  const refreshRef = useRef<() => void>(() => {})
  const playing = state?.room.status === 'playing'

  useEffect(() => {
    let active = true
    let busy = false
    let again = false
    let unsubscribe = () => {}

    const stop = () => {
      active = false
      refreshRef.current = () => {}
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
    }

    const refresh = async () => {
      if (busy) {
        again = true
        return
      }
      busy = true
      try {
        const next = await getRoomState(roomId)
        if (active) {
          setState(next)
          setClockOffset(Date.parse(next.serverNow) - Date.now())
          setError(null)
          if (next.room.status === 'closed') stop()
        }
      } catch (cause) {
        if (active) {
          const failure = toRoomError(cause)
          setError(failure)
          if (isGone(failure)) stop()
        }
      } finally {
        busy = false
        if (again && active) {
          again = false
          void refresh()
        }
      }
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }

    refreshRef.current = () => void refresh()
    unsubscribe = subscribeToRoom(roomId, () => void refresh())
    document.addEventListener('visibilitychange', onVisible)
    void refresh()

    return stop
  }, [roomId])

  useEffect(() => {
    const timer = window.setInterval(() => refreshRef.current(), playing ? GAME_REFRESH_MS : LOBBY_REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [playing])

  const refresh = useCallback(() => refreshRef.current(), [])

  return { state, error, clockOffset, refresh }
}
