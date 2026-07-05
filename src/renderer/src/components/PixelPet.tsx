import { useEffect, useMemo, useState } from 'react'
import type { Animal } from '../../../shared/types'

const SIZE = 12

// 12x12 glyph-matrix pets ('#' = lit). Eyes are the OFF pixels in rows 5–6 —
// expressions are derived from the base so every frame stays aligned.
const BASE: Record<Animal, string[]> = {
  cat: [
    '.#........#.',
    '.##......##.',
    '.###....###.',
    '.##########.',
    '############',
    '###..##..###',
    '###..##..###',
    '############',
    '#####..#####',
    '####.##.####',
    '.##########.',
    '..########..'
  ],
  dog: [
    '##........##',
    '###......###',
    '####....####',
    '.##########.',
    '############',
    '###..##..###',
    '###..##..###',
    '############',
    '####....####',
    '#####..#####',
    '.##########.',
    '..########..'
  ],
  bunny: [
    '..##....##..',
    '..##....##..',
    '..##....##..',
    '.##########.',
    '############',
    '###..##..###',
    '###..##..###',
    '############',
    '#####..#####',
    '####.##.####',
    '.##########.',
    '..########..'
  ],
  fox: [
    '#..........#',
    '##........##',
    '###......###',
    '####.##.####',
    '############',
    '###..##..###',
    '###..##..###',
    '############',
    '#####..#####',
    '.####..####.',
    '..########..',
    '...######...'
  ]
}

const EYE_ROWS = [5, 6]

function shiftEyes(base: string[], delta: number): string[] {
  return base.map((row, r) => {
    if (!EYE_ROWS.includes(r)) return row
    const cells = row.split('')
    const out = row.split('').map(() => '#')
    cells.forEach((ch, c) => {
      if (ch === '.') {
        const nc = Math.min(SIZE - 1, Math.max(0, c + delta))
        out[nc] = '.'
      }
    })
    return out.join('')
  })
}

function squint(base: string[]): string[] {
  // close the top row of the eyes, keep the bottom → same columns, no shifting
  return base.map((row, r) => (r === EYE_ROWS[0] ? row.replace(/\./g, '#') : row))
}

function frames(animal: Animal): string[][] {
  const base = BASE[animal]
  return [base, base, shiftEyes(base, -1), base, shiftEyes(base, 1), squint(base)]
}

function toCells(frame: string[]): boolean[] {
  const cells: boolean[] = []
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) cells.push(frame[r]?.[c] === '#')
  }
  return cells
}

interface Props {
  animal: Animal
  /** cycle expressions + shimmer while a session is thinking/working */
  active: boolean
}

export function PixelPet({ animal, active }: Props): JSX.Element {
  const [tick, setTick] = useState(0)
  const animalFrames = useMemo(() => frames(animal), [animal])

  useEffect(() => {
    if (!active) {
      setTick(0)
      return
    }
    const t = setInterval(() => setTick((n) => n + 1), 320)
    return () => clearInterval(t)
  }, [active])

  const cells = useMemo(() => {
    const frame = active ? animalFrames[tick % animalFrames.length] : animalFrames[0]
    const base = toCells(frame)
    if (!active) return base
    // subtle glyph shimmer on the outline only — never on the face, so
    // expressions stay readable
    const flipped = [...base]
    for (let i = 0; i < 5; i++) {
      const idx = (tick * 41 + i * 67) % (SIZE * SIZE)
      const r = Math.floor(idx / SIZE)
      if (r <= 3 || r >= 10) flipped[idx] = !flipped[idx]
    }
    return flipped
  }, [active, tick, animalFrames])

  return (
    <span className="pixel-grid" aria-hidden>
      {cells.map((on, i) => (
        <span key={i} className={on ? 'px on' : 'px'} />
      ))}
    </span>
  )
}
