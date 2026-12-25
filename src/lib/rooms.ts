import { supabase } from './supabase'

export const MAX_PLAYERS = 12
export const CODE_LENGTH = 6
export const NAME_LENGTH = 20

export type Player = {
  id: string
  name: string
  score: number
  isHost: boolean
  isConnected: boolean
}

export type RoomState = {
  room: { id: string; code: string; status: 'lobby' | 'playing' | 'finished' | 'closed' }
  me: string
  players: Player[]
}

const messages = {
  ROOM_NOT_FOUND: 'No room has that code. Check it and try again.',
  ROOM_CLOSED: 'That room has closed.',
  ROOM_FULL: `That room is full (${MAX_PLAYERS} players).`,
  NAME_TAKEN: 'Someone in this room already uses that name. Pick another.',
  INVALID_NAME: `Enter a name of 1 to ${NAME_LENGTH} characters.`,
  NOT_IN_ROOM: "You're no longer in this room.",
  TOO_MANY_ROOMS: "You've made a lot of rooms. Try again in an hour.",
  GUESTS_OFF: 'Guest sign-in is turned off for this app.',
  NOT_CONFIGURED: "This app isn't connected to its server yet.",
  UNKNOWN: "Couldn't reach the room. Check your connection and try again.",
}

export type RoomErrorCode = keyof typeof messages

export class RoomError extends Error {
  readonly code: RoomErrorCode

  constructor(code: RoomErrorCode) {
    super(messages[code])
    this.code = code
  }
}

export function toRoomError(error: unknown): RoomError {
  if (error instanceof RoomError) return error
  const { message, code } = (error ?? {}) as { message?: string; code?: string }
  if (code === 'anonymous_provider_disabled') return new RoomError('GUESTS_OFF')
  return new RoomError(message && message in messages ? (message as RoomErrorCode) : 'UNKNOWN')
}

export function normalizeCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH)
}

function client() {
  if (!supabase) throw new RoomError('NOT_CONFIGURED')
  return supabase
}

let signingIn: Promise<void> | null = null

// Shared so two callers at once can't create two guest identities.
function ensureSession() {
  signingIn ??= (async () => {
    const { data } = await client().auth.getSession()
    if (data.session) return
    const { error } = await client().auth.signInAnonymously()
    if (error) throw toRoomError(error)
  })().finally(() => {
    signingIn = null
  })
  return signingIn
}

export async function createRoom(name: string) {
  await ensureSession()
  const { data, error } = await client().rpc('create_room', { p_display_name: name })
  if (error) throw toRoomError(error)
  return data
}

export async function joinRoom(code: string, name: string) {
  await ensureSession()
  const { data, error } = await client().rpc('join_room', { p_code: code, p_display_name: name })
  if (error) throw toRoomError(error)
  return data
}

/** Also tells the server this player is still connected. */
export async function getRoomState(roomId: string) {
  await ensureSession()
  const { data, error } = await client().rpc('get_room_state', { p_room_id: roomId })
  if (error) throw toRoomError(error)
  return data as unknown as RoomState
}

export async function leaveRoom(roomId: string) {
  await ensureSession()
  const { error } = await client().rpc('leave_room', { p_room_id: roomId })
  if (error) throw toRoomError(error)
}

export function subscribeToRoom(roomId: string, onChange: () => void) {
  let stop = () => {}
  let cancelled = false

  ensureSession()
    .then(() => {
      if (cancelled || !supabase) return
      const channel = supabase
        .channel(`room:${roomId}:${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, onChange)
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') onChange()
        })
      stop = () => void supabase?.removeChannel(channel)
    })
    .catch(() => {
      // The regular refresh reports sign-in problems.
    })

  return () => {
    cancelled = true
    stop()
  }
}
