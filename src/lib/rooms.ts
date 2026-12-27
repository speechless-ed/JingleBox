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

export type GameType = 'emoji' | 'hot_takes'

export type Question = { prompt: string; options: string[] }

/** Sent only once a round has closed. `picks` counts the players per option. */
export type Reveal = { correct: number | null; picks: number[]; points: Record<string, number> }

export type Game = {
  type: GameType
  round: number
  totalRounds: number
  phase: 'question' | 'results' | 'finished'
  endsAt: string | null
  question: Question | null
  myAnswer: number | null
  answered: string[]
  voteCount: number
  reveal: Reveal | null
}

export type RoomState = {
  room: { id: string; code: string; status: 'lobby' | 'playing' | 'finished' | 'closed' }
  me: string
  serverNow: string
  game: Game | null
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
  NOT_HOST: 'Only the host can do that.',
  INVALID_GAME: "That game isn't available.",
  GAME_IN_PROGRESS: 'Finish the game first.',
  ROUND_CLOSED: 'That round has already closed.',
  INVALID_ANSWER: "That isn't one of the choices.",
  NO_QUESTIONS: "The questions for this game haven't been loaded yet.",
  GUESTS_OFF: 'Guest sign-in is turned off for this app.',
  TOO_MANY_SIGNINS: 'Too many new players from this network just now. Wait a few minutes and try again.',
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
  if (code === 'over_request_rate_limit') return new RoomError('TOO_MANY_SIGNINS')
  return new RoomError(message && message in messages ? (message as RoomErrorCode) : 'UNKNOWN')
}

/** The player is out or the room is over, so asking again can't change the answer. */
export const isGone = (error: RoomError) => error.code === 'NOT_IN_ROOM' || error.code === 'ROOM_CLOSED'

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

async function roomAction(call: () => PromiseLike<{ error: unknown }>) {
  await ensureSession()
  const { error } = await call()
  if (error) throw toRoomError(error)
}

/** The server decides whether it was right and how many points it earns. */
export const submitAnswer = (roomId: string, round: number, option: number) =>
  roomAction(() => client().rpc('submit_answer', { p_room_id: roomId, p_round: round, p_option: option }))

export const submitVote = (roomId: string, round: number, option: number) =>
  roomAction(() => client().rpc('submit_vote', { p_room_id: roomId, p_round: round, p_option: option }))

// Host controls. The server checks that the caller really is the host.
export const startGame = (roomId: string, game: GameType) =>
  roomAction(() => client().rpc('start_game', { p_room_id: roomId, p_game: game }))

export const advanceGame = (roomId: string, game: Game) =>
  roomAction(() => client().rpc('advance_game', { p_room_id: roomId, p_round: game.round, p_phase: game.phase }))

export const endGame = (roomId: string) => roomAction(() => client().rpc('end_game', { p_room_id: roomId }))

export const returnToLobby = (roomId: string) =>
  roomAction(() => client().rpc('return_to_lobby', { p_room_id: roomId }))

export const resetScores = (roomId: string) => roomAction(() => client().rpc('reset_scores', { p_room_id: roomId }))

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
