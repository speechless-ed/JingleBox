import { useEffect, useState } from 'react'

type CountdownProps = {
  endsAt: string
  clockOffset: number
  onExpire: () => void
}

export function Countdown({ endsAt, clockOffset, onExpire }: CountdownProps) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [])

  const seconds = Math.max(0, Math.ceil((Date.parse(endsAt) - (now + clockOffset)) / 1000))
  const expired = seconds === 0

  // Asks the server again the moment time is up, without waiting for the next refresh.
  useEffect(() => {
    if (!expired) return
    const timer = window.setTimeout(onExpire, 300)
    return () => window.clearTimeout(timer)
  }, [expired, onExpire])

  return (
    <p role="timer" aria-label="Seconds left" className="font-display text-6xl font-bold text-accent tabular-nums">
      {seconds}
    </p>
  )
}
