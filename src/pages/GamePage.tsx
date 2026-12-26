import { useState } from 'react'
import { Champion } from '../components/Champion'
import { EmojiRound } from '../components/EmojiRound'
import { HotTakeRound } from '../components/HotTakeRound'
import { Leaderboard } from '../components/Leaderboard'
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

/** The frame both games share: title, the round itself, host controls and players. */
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
  // Positions stay still while a round is open; the ranking appears once points are in.
  const ranked = finished || game.phase === 'results'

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
          {game.type === 'emoji' ? (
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
          ) : (
            <HotTakeRound
              key={`${game.round}:${question.prompt}`}
              roomId={room.id}
              me={me}
              game={game}
              question={question}
              playerCount={players.length}
              clockOffset={clockOffset}
              refresh={refresh}
            />
          )}
          {game.phase === 'results' && !isHost && (
            <p className="text-center text-sm text-muted">Waiting for {hostName} to continue.</p>
          )}
        </>
      ) : (
        finished ? (
          <Champion players={players} me={me} />
        ) : (
          <GlassCard className="text-center text-sm text-muted">
            There's no question for this round.{' '}
            {isHost ? 'End the game and start a new one.' : `Waiting for ${hostName}.`}
          </GlassCard>
        )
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

      <section aria-label="Players" className="flex flex-col gap-3 pt-2">
        {ranked ? (
          <>
            <h2 className="font-display text-lg font-semibold">Leaderboard</h2>
            <Leaderboard players={players} me={me} gained={notes} />
          </>
        ) : (
          <PlayerGrid players={players} me={me} notes={notes} />
        )}
      </section>
    </>
  )
}
