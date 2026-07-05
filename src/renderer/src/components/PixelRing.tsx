const DOTS = 18
const CYCLE_S = 1.2

/** Pixelated Play-Store-style working ring: square LEDs chasing around the bubble. */
export function PixelRing({ alert }: { alert?: boolean }): JSX.Element {
  return (
    <span className={`pixel-ring ${alert ? 'ring-alert' : ''}`} aria-hidden>
      {Array.from({ length: DOTS }, (_, i) => (
        <span
          key={i}
          className="ring-dot"
          style={{
            transform: `rotate(${(i / DOTS) * 360}deg) translateY(-34px)`,
            animationDelay: `${-((i / DOTS) * CYCLE_S).toFixed(3)}s`
          }}
        />
      ))}
    </span>
  )
}
