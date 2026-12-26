import { useCallback, useEffect, useRef, useState } from 'react'
import { getRoomState, subscribeToRoom, toRoomError, type RoomError, type RoomState } from '../lib/rooms'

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
        }
      } catch (cause) {
        if (active) setError(toRoomError(cause))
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
    void refresh()
    const unsubscribe = subscribeToRoom(roomId, () => void refresh())
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      active = false
      refreshRef.current = () => {}
      unsubscribe()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [roomId])

  useEffect(() => {
    const timer = window.setInterval(() => refreshRef.current(), playing ? GAME_REFRESH_MS : LOBBY_REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [playing])

  const refresh = useCallback(() => refreshRef.current(), [])

  return { state, error, clockOffset, refresh }
}
