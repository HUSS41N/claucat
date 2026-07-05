import { useEffect, useState } from 'react'

// tiny 12x8 side-view cat, two walk frames (legs alternate)
const WALK: string[][] = [
  [
    '.#.#........',
    '.####.......',
    '.####......#',
    '.###########',
    '.##########.',
    '.##########.',
    '..#..#..#...',
    '..#..#...#..'
  ],
  [
    '.#.#........',
    '.####.......',
    '.####......#',
    '.###########',
    '.##########.',
    '.##########.',
    '.#..#..#....',
    '#...#...#...'
  ]
]

export function WalkingCat(): JSX.Element {
  const [frame, setFrame] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setFrame((f) => f ^ 1), 220)
    return () => clearInterval(t)
  }, [])
  const rows = WALK[frame]
  return (
    <span className="walker" aria-hidden>
      <span className="walker-sprite">
        {rows.flatMap((row, r) =>
          row.split('').map((ch, c) => (
            <span key={`${r}-${c}`} className={ch === '#' ? 'wpx on' : 'wpx'} />
          ))
        )}
      </span>
    </span>
  )
}
