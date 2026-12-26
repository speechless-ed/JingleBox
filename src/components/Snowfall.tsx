// Fixed positions worked out from the index, so the snow doesn't jump when the screen re-renders.
const flakes = Array.from({ length: 24 }, (_, index) => ({
  left: (index * 41) % 100,
  size: 3 + (index % 4),
  duration: 7 + (index % 6),
  delay: -((index * 13) % 11),
}))

/** Decoration only. Hidden for people who ask for less motion. */
export function Snowfall() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 overflow-hidden motion-reduce:hidden">
      {flakes.map((flake, index) => (
        <span
          key={index}
          className="absolute -top-2 animate-snow rounded-full bg-fg/60"
          style={{
            left: `${flake.left}%`,
            width: flake.size,
            height: flake.size,
            animationDuration: `${flake.duration}s`,
            animationDelay: `${flake.delay}s`,
          }}
        />
      ))}
    </div>
  )
}
