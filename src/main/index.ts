import { app, ipcMain, Tray, Menu, Notification, nativeImage, BrowserWindow, screen } from 'electron'
import { homedir } from 'node:os'
import { basename } from 'node:path'
import { execFile } from 'node:child_process'
import { createOverlayWindow, setView, clampToNearestDisplay, moveToDisplay, ensureOnScreen } from './windows'
import { SessionWatcher } from './session-watcher'
import { HookServer } from './hook-server'
import { hooksInstalled, installHooks, uninstallHooks } from './hook-installer'
import { ChatBridge } from './chat-bridge'
import { summarizeToolInput } from './tool-summary'
import { VisibilityManager } from './visibility'
import { getSettings, setSettings, applyLoginItem } from './settings'
import type { ViewMode, ApprovalRequest, AppSettings } from '../shared/types'

// GUI apps on macOS don't inherit the shell PATH; the Agent SDK spawns `claude`
if (process.platform === 'darwin') {
  process.env.PATH = [
    process.env.PATH,
    '/usr/local/bin',
    '/opt/homebrew/bin',
    `${homedir()}/.local/bin`,
    `${homedir()}/.claude/local`
  ].join(':')
}

const watcher = new SessionWatcher()
const hookServer = new HookServer()
const chatBridge = new ChatBridge()
let win: BrowserWindow | null = null
let tray: Tray | null = null
let visibility: VisibilityManager | null = null
let dragOrigin: number[] | null = null
let currentView: ViewMode = 'bubble'
let savePosTimer: NodeJS.Timeout | null = null

/** remember where the user parked the bubble (debounced; bubble view only) */
function saveBubblePos(): void {
  if (currentView !== 'bubble' || !win) return
  if (savePosTimer) clearTimeout(savePosTimer)
  savePosTimer = setTimeout(() => {
    if (!win || currentView !== 'bubble') return
    const [x, y] = win.getPosition()
    setSettings({ bubblePos: { x, y } })
  }, 500)
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.whenReady().then(boot)
}

async function boot(): Promise<void> {
  if (process.platform === 'darwin') app.dock.hide()

  win = createOverlayWindow(getSettings().bubblePos)
  win.on('moved', saveBubblePos)
  screen.on('display-removed', () => {
    if (win) ensureOnScreen(win)
    setupTray()
  })
  screen.on('display-added', () => setupTray())
  screen.on('display-metrics-changed', () => {
    if (win) ensureOnScreen(win)
  })
  visibility = new VisibilityManager(win, () =>
    watcher
      .getSessions()
      .filter((s) => s.state !== 'stale')
      .map((s) => s.projectName)
  )
  visibility.editorHiding = getSettings().hideInVSCode
  visibility.start()
  setupTray()
  setupIpc()

  watcher.on('sessions', (sessions) => win?.webContents.send('sessions', sessions))
  watcher.on('append', (sessionId, entries) => win?.webContents.send('transcript-append', sessionId, entries))
  chatBridge.on('chat', (event) => win?.webContents.send('chat', event))

  hookServer.on('hook', (event) => {
    const stateMap: Record<string, 'running' | 'waiting' | 'idle'> = {
      SessionStart: 'running',
      UserPromptSubmit: 'running',
      Notification: 'waiting',
      Stop: 'idle',
      SessionEnd: 'idle'
    }
    const state = stateMap[event.hookEventName]
    if (state) watcher.setHookState(event.sessionId, state)

    const project = event.cwd ? basename(event.cwd) : 'Claude Code'
    if (event.hookEventName === 'Stop') {
      notify(`${project}: Claude finished`, 'The session is idle — reply from the bubble.')
    } else if (event.hookEventName === 'Notification' && event.message) {
      notify(`${project}: Claude needs you`, event.message)
    }
  })

  // terminal sessions blocked on a permission dialog: surface Allow/Deny in the bubble
  hookServer.on('permission', (req) => {
    watcher.setHookState(req.sessionId, 'waiting')
    const projectName = req.cwd ? basename(req.cwd) : 'Claude Code'
    const detail = summarizeToolInput(req.toolName, req.toolInput)
    const approval: ApprovalRequest = {
      requestId: req.requestId,
      sessionId: req.sessionId,
      projectName,
      toolName: req.toolName,
      detail
    }
    win?.webContents.send('approval', approval)
    if (win && !win.isVisible()) win.showInactive()
    notify(`${projectName}: allow ${req.toolName}?`, detail || 'Claude is asking for permission')
  })
  hookServer.on('permission-resolved', (requestId, sessionId) => {
    watcher.setHookState(sessionId, 'running')
    win?.webContents.send('approval-resolved', requestId)
  })

  await hookServer.start()
  await watcher.start()

  if (!(await hooksInstalled())) {
    const res = await installHooks()
    if (!res.ok) console.warn('hook install skipped:', res.error)
  }
  applyLoginItem()
}

function notify(title: string, body: string): void {
  if (visibility?.isQuiet()) return
  if (Notification.isSupported()) new Notification({ title, body, silent: true }).show()
}

function openInEditor(cwd: string): void {
  if (!cwd) return
  // focuses the existing VS Code window for that folder, or opens a new one
  execFile('open', ['-a', 'Visual Studio Code', cwd], (err) => {
    if (err) execFile('open', [cwd])
  })
}

function loginClaude(): void {
  // open a Terminal running the interactive login flow
  const script = 'tell application "Terminal"\nactivate\ndo script "claude /login"\nend tell'
  execFile('osascript', script.split('\n').flatMap((l) => ['-e', l]))
}

/** half-screen split: push the last-used other app to the left half */
function splitOtherAppLeft(): void {
  const other = visibility?.lastOtherApp
  if (!other) return
  const b = win?.getBounds()
  if (!b) return
  const { workArea } = screen.getDisplayMatching(b)
  const script = [
    'tell application "System Events"',
    `tell process "${other.replace(/"/g, '')}"`,
    `set position of front window to {${workArea.x}, ${workArea.y}}`,
    `set size of front window to {${Math.floor(workArea.width / 2)}, ${workArea.height}}`,
    'end tell',
    'end tell'
  ]
  execFile('osascript', script.flatMap((l) => ['-e', l]), () => {
    // needs Accessibility permission — silently skip if denied
  })
}

function setupTray(): void {
  if (!tray) {
    tray = new Tray(nativeImage.createEmpty())
    tray.setTitle('✳')
    tray.setToolTip('ClauCat')
  }
  const displays = screen.getAllDisplays()
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Show / Hide bubble',
        click: () => visibility?.toggleManual()
      },
      {
        label: 'Move to display',
        visible: displays.length > 1,
        submenu: displays.map((d, i) => ({
          label: `Display ${i + 1}${d.internal ? ' (built-in)' : ''} — ${d.size.width}×${d.size.height}`,
          click: () => {
            if (!win) return
            moveToDisplay(win, d)
            saveBubblePos()
          }
        }))
      },
      {
        label: 'Snooze',
        submenu: [
          { label: '30 minutes', click: () => visibility?.snooze(30) },
          { label: '1 hour', click: () => visibility?.snooze(60) },
          { label: '3 hours', click: () => visibility?.snooze(180) },
          { type: 'separator' },
          { label: 'End snooze', click: () => visibility?.snooze(0) }
        ]
      },
      { type: 'separator' },
      {
        label: 'Reinstall Claude Code hooks',
        click: async () => {
          const res = await installHooks()
          notify('ClauCat', res.ok ? 'Hooks installed.' : `Hook install failed: ${res.error}`)
        }
      },
      {
        label: 'Uninstall hooks',
        click: async () => {
          const res = await uninstallHooks()
          notify('ClauCat', res.ok ? 'Hooks removed.' : `Uninstall failed: ${res.error}`)
        }
      },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ])
  )
}

function setupIpc(): void {
  ipcMain.handle('sessions:get', () => watcher.getSessions())
  ipcMain.handle('session:open', (_e, sessionId: string) => watcher.getTranscript(sessionId))
  ipcMain.handle('hooks:status', () => hooksInstalled())
  ipcMain.handle('hooks:install', () => installHooks())
  ipcMain.on('view:set', (_e, view: ViewMode) => {
    if (!win) return
    currentView = view
    if (view === 'half') splitOtherAppLeft()
    setView(win, view)
  })
  ipcMain.on('claude:login', () => loginClaude())
  ipcMain.on('drag:start', () => {
    dragOrigin = win?.getPosition() ?? null
  })
  ipcMain.on('drag:move', (_e, dx: number, dy: number) => {
    if (!win || !dragOrigin) return
    const b = win.getBounds()
    // clamp against the display the PROPOSED position lands on, so the bubble
    // can be dragged across monitors instead of sticking to its current one
    const pos = clampToNearestDisplay({
      x: dragOrigin[0] + dx,
      y: dragOrigin[1] + dy,
      width: b.width,
      height: b.height
    })
    win.setPosition(pos.x, pos.y, false)
    saveBubblePos()
  })
  ipcMain.on('chat:send', (_e, sessionId: string, text: string) => {
    const info = watcher.getRecordInfo(sessionId)
    void chatBridge.send(sessionId, info?.cwd ?? '', text)
  })
  ipcMain.on('chat:permission', (_e, requestId: string, allow: boolean) => {
    chatBridge.respondPermission(requestId, allow)
  })
  ipcMain.on('approval:respond', (_e, requestId: string, allow: boolean) => {
    hookServer.respondPermission(requestId, allow)
  })
  ipcMain.on('session:editor', (_e, sessionId: string) => {
    openInEditor(watcher.getRecordInfo(sessionId)?.cwd ?? '')
  })
  ipcMain.on('snooze', (_e, minutes: number) => visibility?.snooze(minutes))
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:set', (_e, patch: Partial<AppSettings>) => {
    const next = setSettings(patch)
    if (visibility) visibility.editorHiding = next.hideInVSCode
    return next
  })
}

app.on('window-all-closed', () => {
  // keep running in the tray
})

app.on('before-quit', async () => {
  visibility?.stop()
  hookServer.stop()
  await watcher.stop()
})
