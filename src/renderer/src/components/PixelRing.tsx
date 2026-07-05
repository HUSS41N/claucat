const DOTS = 18
const CYCLE_S = 1.2

interface Props {
  alert?: boolean
  style?: string
  /** orbit radius in px (34 = full bubble, small values for previews) */
  radius?: number
  mini?: boolean
}

/** Pixelated working ring: square LEDs animating around the bubble. */
export function PixelRing({ alert, style = 'chase', radius = 34, mini }: Props): JSX.Element {
  return (
    <span
      className={`pixel-ring rs-${style} ${alert ? 'ring-alert' : ''} ${mini ? 'mini' : ''}`}
      aria-hidden
    >
      {Array.from({ length: DOTS }, (_, i) => (
        <span
          key={i}
          className="ring-dot"
          style={{
            transform: `rotate(${(i / DOTS) * 360}deg) translateY(-${radius}px)`,
            animationDelay: `${-((i / DOTS) * CYCLE_S).toFixed(3)}s`
          }}
        />
      ))}
    </span>
  )
}
