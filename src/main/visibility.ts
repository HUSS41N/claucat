import { BrowserWindow } from 'electron'
import { execFile } from 'node:child_process'

const VSCODE_APPS = ['Code', 'Visual Studio Code', 'Code - Insiders', 'Cursor']
const POLL_MS = 1200

/**
 * Decides whether the bubble should be on screen.
 * Hidden when: manually hidden (tray), snoozed, or the user is already looking
 * at one of the tracked sessions inside VS Code (frontmost window matches a
 * session's project name).
 */
export class VisibilityManager {
  private win: BrowserWindow
  private manualHidden = false
  private snoozeUntil = 0
  private hiddenForEditor = false
  private snoozeTimer: NodeJS.Timeout | null = null
  private pollTimer: NodeJS.Timeout | null = null
  private scriptFailures = 0
  private projectNames: () => string[]
  /** consecutive polls NOT on a tracked editor window — hide instantly, show with hysteresis */
  private clearPolls = 0
  /** last frontmost app that wasn't us — used by half-screen split */
  lastOtherApp = ''
  /** user setting: hide the bubble while a tracked project's editor is focused */
  editorHiding = true

  constructor(win: BrowserWindow, projectNames: () => string[]) {
    this.win = win
    this.projectNames = projectNames
  }

  start(): void {
    this.pollTimer = setInterval(() => void this.pollFrontmost(), POLL_MS)
  }

  stop(): void {
    if (this.pollTimer) clearInterval(this.pollTimer)
    if (this.snoozeTimer) clearTimeout(this.snoozeTimer)
  }

  toggleManual(): void {
    this.manualHidden = !this.manualHidden
    this.apply()
  }

  /** minutes <= 0 ends the snooze */
  snooze(minutes: number): void {
    if (this.snoozeTimer) clearTimeout(this.snoozeTimer)
    this.snoozeTimer = null
    this.snoozeUntil = minutes > 0 ? Date.now() + minutes * 60_000 : 0
    if (minutes > 0) {
      this.snoozeTimer = setTimeout(() => this.apply(), minutes * 60_000 + 500)
    }
    this.apply()
  }

  isQuiet(): boolean {
    return this.manualHidden || Date.now() < this.snoozeUntil
  }

  private apply(): void {
    const shouldHide = this.isQuiet() || this.hiddenForEditor
    if (shouldHide && this.win.isVisible()) this.win.hide()
    else if (!shouldHide && !this.win.isVisible()) this.win.showInactive()
  }

  private pollFrontmost(): Promise<void> {
    if (this.isQuiet() || this.scriptFailures >= 5) return Promise.resolve()
    return new Promise((resolve) => {
      const script = [
        'tell application "System Events"',
        'set p to first process whose frontmost is true',
        'set appName to name of p',
        'try',
        'set winTitle to name of front window of p',
        'on error',
        'set winTitle to ""',
        'end try',
        'end tell',
        'appName & "|||" & winTitle'
      ]
      execFile(
        'osascript',
        script.flatMap((l) => ['-e', l]),
        { timeout: 1500 },
        (err, stdout) => {
          if (err) {
            // likely missing Automation/Accessibility permission — stop trying after a few
            this.scriptFailures++
            resolve()
            return
          }
          this.scriptFailures = 0
          const [appName = '', winTitle = ''] = stdout.trim().split('|||')
          if (appName && appName !== 'Electron' && appName !== 'GlyphCat') this.lastOtherApp = appName
          const inVSCode = VSCODE_APPS.some((a) => appName === a || appName.startsWith(a))
          let onTrackedProject = false
          if (inVSCode) {
            const title = winTitle.toLowerCase()
            const names = this.projectNames()
            // no window title (no accessibility permission) → treat any VS Code focus as a match
            onTrackedProject = title === '' || names.some((n) => n && title.includes(n.toLowerCase()))
          }
          // hide immediately; require 3 consecutive clear polls before showing
          // again, so transient VS Code popups (new-terminal picker, quick open)
          // don't flash the bubble onto the screen
          if (inVSCode && onTrackedProject && this.editorHiding) {
            this.clearPolls = 0
            this.hiddenForEditor = true
          } else {
            this.clearPolls++
            if (this.clearPolls >= 3) this.hiddenForEditor = false
          }
          this.apply()
          resolve()
        }
      )
    })
  }
}
