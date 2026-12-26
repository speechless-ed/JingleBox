import { useState } from 'react'
import { Countdown } from '../components/Countdown'
import { EmojiRound } from '../components/EmojiRound'
import { PlayerGrid } from '../components/PlayerGrid'
import { Button } from '../components/ui/Button'
import { GlassCard } from '../components/ui/GlassCard'
import { useAction } from '../hooks/useAction'
import { gameTitle } from '../lib/games'
import { advanceGame, endGame, returnToLobby, type Game, type RoomState } from '../lib/rooms'

type GamePageProps = {
  state: RoomState
  game: Game
  clockOffset: number
  refresh: () => void
}

/** The round frame both games share. Votes plug into it in a later stage. */
export function GamePage({ state, game, clockOffset, refresh }: GamePageProps) {
  const { room, players, me } = state
  const { busy, problem, run } = useAction(refresh)
  // The "tap again" state belongs to one moment of the game, so it can't linger into a later round.
  const [confirmFor, setConfirmFor] = useState('')
  const moment = `${game.round}:${game.phase}`
  const confirmingEnd = confirmFor === moment

  const isHost = players.some((player) => player.id === me && player.isHost)
  const hostName = players.find((player) => player.isHost)?.name ?? 'the host'
  const finished = game.phase === 'finished'
  const lastRound = game.round === game.totalRounds
  const unit = game.type === 'emoji' ? 'Question' : 'Vote'
  const question = finished ? null : game.question

  const notes: Record<string, string> = {}
  if (question && game.reveal) {
    for (const [id, points] of Object.entries(game.reveal.points)) notes[id] = `+${points}`
  } else if (question) {
    for (const id of game.answered) notes[id] = 'Answered'
  }

  return (
    <>
      <div className="text-center">
        <h1 className="font-display text-2xl font-bold">{gameTitle(game.type)}</h1>
        <p className="text-sm text-muted">
          {finished ? 'Finished' : `${unit} ${game.round} of ${game.totalRounds}`}
          {isHost && " · You're the host"}
        </p>
      </div>

      {question ? (
        <>
          <EmojiRound
            key={`${game.round}:${question.prompt}`}
            roomId={room.id}
            me={me}
            game={game}
            question={question}
            players={players}
            clockOffset={clockOffset}
            refresh={refresh}
          />
          {game.phase === 'results' && !isHost && (
            <p className="text-center text-sm text-muted">Waiting for {hostName} to continue.</p>
          )}
        </>
      ) : (
        <GlassCard className="flex min-h-48 flex-col items-center justify-center gap-3 text-center" aria-live="polite">
          {game.phase === 'question' && (
            <>
              {game.endsAt && <Countdown endsAt={game.endsAt} clockOffset={clockOffset} onExpire={refresh} />}
              <h2 className="font-display text-xl font-semibold">Round {game.round} is open</h2>
              <p className="text-sm text-muted">The votes arrive in a later update.</p>
            </>
          )}
          {game.phase === 'results' && (
            <>
              <h2 className="font-display text-xl font-semibold">Round {game.round} is closed</h2>
              <p className="text-sm text-muted">Waiting for {isHost ? 'you' : hostName} to continue.</p>
            </>
          )}
          {finished && (
            <>
              <h2 className="font-display text-3xl font-bold text-accent">Game over</h2>
              <p className="text-sm text-muted">
                {game.type === 'emoji' ? 'Final scores are below.' : 'Thanks for playing.'}
              </p>
            </>
          )}
        </GlassCard>
      )}

      {problem && (
        <p role="alert" className="text-center text-sm text-accent-soft">
          {problem}
        </p>
      )}

      {isHost ? (
        <div className="flex flex-col gap-3">
          {finished ? (
            <Button onClick={() => run(() => returnToLobby(room.id))} disabled={busy}>
              Back to lobby
            </Button>
          ) : (
            <>
              <Button
                // While answers are open, the answer buttons are the main thing on screen.
                variant={game.phase === 'question' ? 'secondary' : 'primary'}
                onClick={() => {
                  setConfirmFor('')
                  void run(() => advanceGame(room.id, game))
                }}
                disabled={busy}
              >
                {game.phase === 'question' ? 'Show results' : lastRound ? 'Finish game' : 'Next round'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => (confirmingEnd ? run(() => endGame(room.id)) : setConfirmFor(moment))}
                onBlur={() => setConfirmFor('')}
              >
                {confirmingEnd ? 'Tap again to end the game' : 'End game'}
              </Button>
            </>
          )}
        </div>
      ) : (
        finished && <p className="text-center text-sm text-muted">Waiting for {hostName} to return to the lobby.</p>
      )}

      <section aria-label="Players" className="pt-2">
        <PlayerGrid players={players} me={me} notes={notes} />
      </section>
    </>
  )
}
