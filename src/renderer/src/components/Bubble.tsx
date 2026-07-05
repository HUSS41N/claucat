import type { Animal } from '../../../shared/types'
import { PixelPet } from './PixelPet'
import { PixelRing } from './PixelRing'

interface Props {
  running: number
  waiting: number
  animal: Animal
  onOpen: () => void
}

export function Bubble({ running, waiting, animal, onOpen }: Props): JSX.Element {
  const badge = waiting > 0 ? '!' : running > 0 ? String(running) : null
  const working = running > 0 || waiting > 0
  return (
    <div className="bubble-wrap">
      <div className="bubble-stage">
        {working && <PixelRing alert={waiting > 0} />}
        <button
          className={`bubble ${waiting > 0 ? 'bubble-waiting' : ''}`}
          onClick={onOpen}
          title="Claude Code sessions (drag the outer edge to move)"
        >
          <PixelPet animal={animal} active={working} />
          {badge && <span className={`bubble-badge ${waiting > 0 ? 'badge-alert' : ''}`}>{badge}</span>}
        </button>
      </div>
    </div>
  )
}
