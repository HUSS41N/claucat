#!/usr/bin/env python3
"""Generate build/icon.png (1024x1024) — glyph-matrix cat on a black rounded square.
Pure stdlib (zlib + struct), no PIL needed."""
import struct, zlib, math, os

S = 1024
CAT = [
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
    '..########..',
]

INSET = 64            # margin around the rounded square
RADIUS = 200          # corner radius
BG = (5, 5, 5)
PX = (255, 255, 255)
DIM = (15, 15, 17)    # unlit matrix cells

GRID = 12
CELL = 56             # lit cell size
GAP = 10
grid_span = GRID * CELL + (GRID - 1) * GAP
gx0 = (S - grid_span) // 2
gy0 = (S - grid_span) // 2

def inside_rounded(x, y):
    x0, y0, x1, y1 = INSET, INSET, S - INSET, S - INSET
    if x < x0 or x >= x1 or y < y0 or y >= y1:
        return 0.0
    cx = min(max(x, x0 + RADIUS), x1 - RADIUS)
    cy = min(max(y, y0 + RADIUS), y1 - RADIUS)
    d = math.hypot(x - cx, y - cy)
    if d <= RADIUS - 1:
        return 1.0
    if d >= RADIUS + 1:
        return 0.0
    return (RADIUS + 1 - d) / 2.0

def cell_at(x, y):
    """(row, col, is_core) for the matrix cell containing x,y, else None"""
    lx, ly = x - gx0, y - gy0
    if lx < 0 or ly < 0:
        return None
    c, r = lx // (CELL + GAP), ly // (CELL + GAP)
    if c >= GRID or r >= GRID:
        return None
    ox, oy = lx % (CELL + GAP), ly % (CELL + GAP)
    if ox >= CELL or oy >= CELL:
        return None
    return int(r), int(c)

rows = []
for y in range(S):
    row = bytearray()
    row.append(0)  # PNG filter: none
    for x in range(S):
        a = inside_rounded(x, y)
        if a <= 0:
            row += bytes((0, 0, 0, 0))
            continue
        rgb = BG
        cell = cell_at(x, y)
        if cell:
            r, c = cell
            rgb = PX if CAT[r][c] == '#' else DIM
        row += bytes((rgb[0], rgb[1], rgb[2], int(255 * a)))
    rows.append(bytes(row))

raw = b''.join(rows)

def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

png = b'\x89PNG\r\n\x1a\n'
png += chunk(b'IHDR', struct.pack('>IIBBBBB', S, S, 8, 6, 0, 0, 0))
png += chunk(b'IDAT', zlib.compress(raw, 9))
png += chunk(b'IEND', b'')

out = os.path.join(os.path.dirname(__file__), 'icon.png')
open(out, 'wb').write(png)
print('wrote', out, len(png), 'bytes')
