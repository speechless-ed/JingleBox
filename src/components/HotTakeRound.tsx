import { CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { useAction } from '../hooks/useAction'
import { submitVote, type Game, type Question } from '../lib/rooms'
import { GlassCard } from './ui/GlassCard'

type HotTakeRoundProps = {
  roomId: string
  me: string
  game: Game
  question: Question
  playerCount: number
  refresh: () => void
}

const sides = ['bg-surface-secondary', 'bg-primary-strong']

export function HotTakeRound({ roomId, me, game, question, playerCount, refresh }: HotTakeRoundProps) {
  const { busy, problem, run } = useAction(refresh)
  const [tapped, setTapped] = useState<number | null>(null)
  const { reveal, round } = game
  const open = game.phase === 'question'
  const choice = game.myAnswer ?? tapped
  // Counts your own tap before the server's next reply includes it.
  const voted = game.voteCount + (game.myAnswer === null && tapped !== null ? 1 : 0)

  const total = reveal ? reveal.picks.reduce((sum, picks) => sum + picks, 0) : 0
  const firstShare = total > 0 ? Math.round(((reveal?.picks[0] ?? 0) / total) * 100) : 0
  // Worked out from the first share so the two always add up to 100.
  const shares = total > 0 ? [firstShare, 100 - firstShare] : [0, 0]

  const vote = (option: number) => {
    setTapped(option)
    void run(async () => {
      try {
        await submitVote(roomId, round, option)
      } catch (cause) {
        setTapped(null)
        throw cause
      }
    })
  }

  let status = 'Cast your vote. The popular side earns a bonus.'
  if (reveal) {
    const points = reveal.points[me]
    if (total === 0) status = 'Nobody voted on this one.'
    else if (points === undefined) status = "You didn't vote on this one."
    else status = points > 10 ? `+${points} points: you're on the popular side!` : `+${points} points for voting`
  } else if (choice !== null) {
    status = `Vote locked in. ${voted} of ${playerCount} voted.`
  } else if (voted > 0) {
    status = `Cast your vote. ${voted} of ${playerCount} voted.`
  }

  return (
    <GlassCard className="flex animate-rise flex-col gap-3 text-center">
      <h2 className="py-2 font-display text-2xl font-semibold text-balance">{question.prompt}</h2>
      <p role="status" className={reveal ? 'font-display text-lg font-semibold text-accent' : 'text-sm text-muted'}>
        {status}
      </p>

      <ul className="flex flex-col gap-3">
        {question.options.map((option, index) => {
          const mine = choice === index
          const picks = reveal?.picks[index] ?? 0
          const faded = !reveal && choice !== null && !mine

          return (
            <li key={option}>
              <button
                type="button"
                aria-pressed={mine}
                disabled={!open || busy || choice !== null}
                onClick={() => vote(index)}
                className={`relative flex min-h-24 w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border px-4 py-3 enabled:cursor-pointer enabled:active:scale-[0.98] ${sides[index]} ${mine ? 'border-accent ring-2 ring-accent-soft' : 'border-glass-border'} ${faded ? 'opacity-60' : ''}`}
              >
                {reveal && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 bg-fg/15 transition-[width] duration-200"
                    style={{ width: `${shares[index]}%` }}
                  />
                )}
                <span className="relative font-display text-lg font-semibold">{option}</span>
                {reveal && (
                  <span className="relative text-sm">
                    <strong className="font-display text-2xl">{shares[index]}%</strong> · {picks}{' '}
                    {picks === 1 ? 'vote' : 'votes'}
                  </span>
                )}
                {mine && (
                  <span className="relative flex items-center gap-1 text-xs text-accent-soft">
                    <CircleCheck aria-hidden="true" className="size-4" />
                    Your vote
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
