import { useEffect, useState } from 'react'
import { getRoomState, subscribeToRoom, toRoomError, type RoomError, type RoomState } from '../lib/rooms'

const REFRESH_MS = 5000

/** The database is the source of truth: live events and the timer both just re-read it. */
export function useRoom(roomId: string) {
  const [state, setState] = useState<RoomState | null>(null)
  const [error, setError] = useState<RoomError | null>(null)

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

    void refresh()
    const unsubscribe = subscribeToRoom(roomId, () => void refresh())
    const timer = window.setInterval(() => void refresh(), REFRESH_MS)
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      active = false
      unsubscribe()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [roomId])

  return { state, error }
}
