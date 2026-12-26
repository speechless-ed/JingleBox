import { useState } from 'react'
import { toRoomError } from '../lib/rooms'

/** Runs one server action at a time, then re-reads the room. */
export function useAction(refresh: () => void) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setProblem('')
    try {
      await action()
      refresh()
    } catch (cause) {
      setProblem(toRoomError(cause).message)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  return { busy, problem, run }
}
