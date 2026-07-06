import { BrowserWindow, screen, shell } from 'electron'
import { join } from 'node:path'
import type { ViewMode } from '../shared/types'

const MARGIN = 20
const SIZES: Record<Exclude<ViewMode, 'half'>, { width: number; height: number }> = {
  bubble: { width: 92, height: 92 },
  panel: { width: 400, height: 660 }
}

export function createOverlayWindow(savedPos: { x: number; y: number } | null = null): BrowserWindow {
  const size = SIZES.bubble
  const restored =
    savedPos && rectOnAnyDisplay({ ...savedPos, ...size }) ? savedPos : bottomRightPosition(size)
  const win = new BrowserWindow({
    ...size,
    ...restored,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  // float above everything, on every Space, including fullscreen apps
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  win.setHasShadow(false)

  // keep the bubble fully on screen after the user drags it
  win.on('moved', () => {
    const b = win.getBounds()
    const { workArea } = screen.getDisplayMatching(b)
    const x = Math.max(workArea.x, Math.min(b.x, workArea.x + workArea.width - b.width))
    const y = Math.max(workArea.y, Math.min(b.y, workArea.y + workArea.height - b.height))
    if (x !== b.x || y !== b.y) win.setBounds({ ...b, x, y }, false)
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  win.once('ready-to-show', () => win.show())
  return win
}

function bottomRightPosition(
  size: { width: number; height: number },
  display = screen.getPrimaryDisplay()
): { x: number; y: number } {
  const { workArea } = display
  return {
    x: workArea.x + workArea.width - size.width - MARGIN,
    y: workArea.y + workArea.height - size.height - MARGIN
  }
}

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

function rectOnAnyDisplay(r: Rect): boolean {
  return screen.getAllDisplays().some((d) => {
    const w = d.workArea
    return r.x < w.x + w.width && r.x + r.width > w.x && r.y < w.y + w.height && r.y + r.height > w.y
  })
}

/** clamp a proposed rect into the workArea of whichever display it overlaps most */
export function clampToNearestDisplay(r: Rect): { x: number; y: number } {
  const { workArea } = screen.getDisplayMatching(r)
  return {
    x: Math.max(workArea.x, Math.min(r.x, workArea.x + workArea.width - r.width)),
    y: Math.max(workArea.y, Math.min(r.y, workArea.y + workArea.height - r.height))
  }
}

/** park the bubble bottom-right of the given display */
export function moveToDisplay(win: BrowserWindow, display: Electron.Display): void {
  const b = win.getBounds()
  const pos = bottomRightPosition({ width: b.width, height: b.height }, display)
  win.setPosition(pos.x, pos.y, false)
}

/** if the window's display disappeared, snap back to the primary display */
export function ensureOnScreen(win: BrowserWindow): void {
  const b = win.getBounds()
  if (!rectOnAnyDisplay(b)) {
    const pos = bottomRightPosition({ width: b.width, height: b.height })
    win.setPosition(pos.x, pos.y, false)
  }
}

/** Resize between bubble and panel keeping the bottom-right corner anchored. */
export function setView(win: BrowserWindow, view: ViewMode): void {
  if (view === 'half') {
    // take the right half of the current display
    const { workArea } = screen.getDisplayMatching(win.getBounds())
    const w = Math.floor(workArea.width / 2)
    win.setBounds({ x: workArea.x + workArea.width - w, y: workArea.y, width: w, height: workArea.height }, false)
    return
  }
  const size = SIZES[view]
  const bounds = win.getBounds()
  const anchorRight = bounds.x + bounds.width
  const anchorBottom = bounds.y + bounds.height
  const { workArea } = screen.getDisplayMatching(bounds).workAreaSize
    ? screen.getDisplayMatching(bounds)
    : screen.getPrimaryDisplay()
  let x = anchorRight - size.width
  let y = anchorBottom - size.height
  x = Math.max(workArea.x + 4, Math.min(x, workArea.x + workArea.width - size.width - 4))
  y = Math.max(workArea.y + 4, Math.min(y, workArea.y + workArea.height - size.height - 4))
  win.setBounds({ x, y, width: size.width, height: size.height }, false)
}
