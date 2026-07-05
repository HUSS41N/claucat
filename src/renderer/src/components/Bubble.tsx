import { useRef } from 'react'
import type { Animal } from '../../../shared/types'
import { PixelPet } from './PixelPet'
import { PixelRing } from './PixelRing'

interface Props {
  running: number
  waiting: number
  animal: Animal
  ringStyle: string
  onOpen: () => void
}

const CLICK_SLOP_PX = 5

export function Bubble({ running, waiting, animal, ringStyle, onOpen }: Props): JSX.Element {
  const badge = waiting > 0 ? '!' : running > 0 ? String(running) : null
  const working = running > 0 || waiting > 0
  const moved = useRef(false)

  // manual drag so the icon itself is draggable AND clickable:
  // small movements = click (open), larger = move the window
  const onMouseDown = (e: React.MouseEvent): void => {
    if (e.button !== 0) return
    moved.current = false
    const sx = e.screenX
    const sy = e.screenY
    window.overlay.dragStart()
    const onMove = (ev: MouseEvent): void => {
      const dx = ev.screenX - sx
      const dy = ev.screenY - sy
      if (Math.abs(dx) > CLICK_SLOP_PX || Math.abs(dy) > CLICK_SLOP_PX) moved.current = true
      if (moved.current) window.overlay.dragMove(dx, dy)
    }
    const onUp = (): void => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      if (!moved.current) onOpen()
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  return (
    <div className="bubble-wrap">
      <div className="bubble-stage">
        {working && <PixelRing alert={waiting > 0} style={ringStyle} />}
        <button
          className={`bubble ${waiting > 0 ? 'bubble-waiting' : ''}`}
          onMouseDown={onMouseDown}
          title="Claude Code sessions — click to open, drag to move"
        >
          <PixelPet animal={animal} active={working} />
          {badge && <span className={`bubble-badge ${waiting > 0 ? 'badge-alert' : ''}`}>{badge}</span>}
        </button>
      </div>
    </div>
  )
}
