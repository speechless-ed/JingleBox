import { Gift, Megaphone, Smile, Users } from 'lucide-react'
import { useState } from 'react'
import gift from '../assets/gift.png'
import { Button } from '../components/ui/Button'
import { GameCard } from '../components/ui/GameCard'

const steps = [
  { title: 'Create or join a room', text: 'The host gets a six-character code.' },
  { title: 'Invite your friends', text: 'Share the code and get everyone in.' },
  { title: 'Play together', text: 'The host picks a game and starts it.' },
  { title: 'Be the champion', text: 'Earn points and top the leaderboard.' },
]

export function LandingPage() {
  const [notice, setNotice] = useState('')
  const showComingSoon = () => setNotice('Rooms are not open yet. They arrive in the next update.')

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-2.5 px-5 py-4">
        <img src={gift} alt="" width="44" height="35" className="h-auto w-11" />
        <span className="font-display text-[22px] font-bold">
          Jingle<span className="text-accent">Box</span>
        </span>
      </header>

      <main className="flex flex-1 flex-col">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-10 gap-y-2 px-5 pt-4 pb-10">
          <section className="flex min-w-0 flex-[1.4_1_420px] flex-col gap-4">
            <p className="text-xs tracking-[0.16em] text-accent uppercase">The ultimate Christmas party experience</p>
            <h1 className="font-display text-[clamp(32px,9.5vw,56px)] leading-[1.1] font-bold">
              <span className="inline-block">One link.</span> <span className="inline-block">One room.</span>{' '}
              <span className="block text-accent">Everyone plays.</span>
            </h1>
            <p className="max-w-md leading-relaxed text-muted">
              Create a room, share the code and play festive games together, each on your own phone.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Button className="max-w-90 flex-[1_1_200px]" onClick={showComingSoon}>
                <Gift aria-hidden="true" className="size-5" />
                Create Room
              </Button>
              <Button variant="secondary" className="max-w-90 flex-[1_1_200px]" onClick={showComingSoon}>
                <Users aria-hidden="true" className="size-5" />
                Join Room
              </Button>
            </div>
            <p className="text-sm text-muted">No account needed. Just your name. Up to 12 players.</p>
            <p role="status" className="min-h-5 text-sm text-accent-soft">
              {notice}
            </p>
          </section>

          <section
            aria-label="Games"
            className="flex min-w-0 flex-[1_1_320px] flex-col gap-4"
          >
            <div className="self-center bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--accent)_24%,transparent),transparent)] px-10 py-6">
              <img src={gift} alt="A red gift box with a gold ribbon" width="200" height="157" className="h-auto w-50" />
            </div>
            <GameCard tone="evergreen" icon={Smile} title="Guess the Emoji" description="Decode Christmas phrases against the clock." />
            <GameCard tone="red" icon={Megaphone} title="Christmas Hot Takes" description="Vote on funny questions and see the split." />
          </section>
        </div>

        <svg aria-hidden="true" viewBox="0 0 1280 90" preserveAspectRatio="none" className="block h-14 w-full fill-paper">
          <path d="M0 90V60C220 10 420 10 640 40S1060 70 1280 20V90Z" />
        </svg>

        <section className="flex-1 bg-paper px-5 pt-4 pb-12 text-ink">
          <div className="mx-auto flex max-w-6xl flex-col gap-6">
            <h2 className="text-center font-display text-[28px] font-bold">How it works</h2>
            <ol className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-5">
              {steps.map((step, index) => (
                <li key={step.title} className="flex gap-3.5">
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-display font-semibold text-paper">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-display font-semibold">{step.title}</h3>
                    <p className="text-sm leading-normal">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>
    </div>
  )
}
