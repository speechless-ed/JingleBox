import { CircleCheck, CircleX } from 'lucide-react'
import { useState } from 'react'
import { useAction } from '../hooks/useAction'
import { submitAnswer, type Game, type Player, type Question } from '../lib/rooms'
import { Countdown } from './Countdown'
import { GlassCard } from './ui/GlassCard'

type EmojiRoundProps = {
  roomId: string
  me: string
  game: Game
  question: Question
  players: Player[]
  clockOffset: number
  refresh: () => void
}

export function EmojiRound({ roomId, me, game, question, players, clockOffset, refresh }: EmojiRoundProps) {
  const { busy, problem, run } = useAction(refresh)
  const [tapped, setTapped] = useState<number | null>(null)
  const { reveal, round } = game
  const open = game.phase === 'question'
  // While the round is open your latest tap shows at once; after that, only the server's record counts.
  const choice = open ? (tapped ?? game.myAnswer) : game.myAnswer
  const answered = players.filter((player) => game.answered.includes(player.id)).length

  const answer = (option: number) => {
    if (option === choice) return
    setTapped(option)
    void run(async () => {
      try {
        await submitAnswer(roomId, round, option)
      } catch (cause) {
        setTapped(null)
        throw cause
      }
    })
  }

  let status = 'Pick one. A faster right answer scores more.'
  if (reveal) {
    const points = reveal.points[me]
    if (points === undefined) status = "You didn't answer this one."
    else status = points > 0 ? `Correct! +${points} points` : 'Not this one. No points.'
  } else if (choice !== null) {
    status = `${answered} of ${players.length} answered. You can change until time runs out; speed counts from your last pick.`
  } else if (answered > 0) {
    status = `Pick one. ${answered} of ${players.length} answered.`
  }

  return (
    <GlassCard className="flex animate-rise flex-col gap-3 text-center">
      {open && game.endsAt && <Countdown endsAt={game.endsAt} clockOffset={clockOffset} onExpire={refresh} />}
      <h2 className="py-1 text-[clamp(2rem,11vw,3rem)] leading-tight break-words">{question.prompt}</h2>
      <p role="status" className={reveal ? 'font-display text-lg font-semibold text-accent' : 'text-sm text-muted'}>
        {status}
      </p>

      <ul className="flex flex-col gap-2">
        {question.options.map((option, index) => {
          const mine = choice === index
          const correct = reveal?.correct === index
          const wrong = reveal !== null && mine && !correct
          const picks = reveal?.picks[index] ?? 0

          let look = 'border-glass-border bg-glass'
          if (correct) look = 'border-accent bg-surface-secondary ring-2 ring-accent'
          else if (wrong) look = 'border-primary-edge bg-primary-strong'
          else if (mine) look = 'border-accent bg-surface-secondary ring-2 ring-accent-soft'
          else if (reveal) look += ' opacity-60'

          return (
            <li key={option}>
              <button
                type="button"
                aria-pressed={mine}
                disabled={!open || busy}
                onClick={() => answer(index)}
                className={`flex min-h-14 w-full items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors enabled:cursor-pointer enabled:hover:bg-surface-secondary ${look}`}
              >
                {correct && <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-accent-soft" />}
                {wrong && <CircleX aria-hidden="true" className="size-5 shrink-0" />}
                <span className="flex-1">
                  <span className="block font-semibold">{option}</span>
                  {(mine || correct) && (
                    <span className="block text-xs text-fg/90">
                      {[correct && 'Correct answer', mine && 'Your answer'].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
                {reveal && (
                  <span className="shrink-0 text-xs text-fg/90">
                    {picks} {picks === 1 ? 'pick' : 'picks'}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>

      {problem && (
        <p role="alert" className="text-sm text-accent-soft">
          {problem}
        </p>
      )}
    </GlassCard>
  )
}
