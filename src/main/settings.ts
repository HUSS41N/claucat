import { app } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppSettings, Animal } from '../shared/types'
import { THEME_IDS, RING_STYLE_IDS } from '../shared/themes'

const DEFAULTS: AppSettings = {
  matrixColor: '#ffffff',
  animal: 'cat',
  launchAtLogin: true,
  theme: 'glyph',
  ringStyle: 'chase',
  hideInVSCode: true,
  bubblePos: null
}

function validPos(p: unknown): { x: number; y: number } | null {
  if (p && typeof p === 'object' && Number.isFinite((p as any).x) && Number.isFinite((p as any).y)) {
    return { x: Math.round((p as any).x), y: Math.round((p as any).y) }
  }
  return null
}

const ANIMALS: Animal[] = ['cat', 'dog', 'bunny', 'fox']

let cached: AppSettings | null = null

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

export function getSettings(): AppSettings {
  if (cached) return cached
  try {
    const raw = JSON.parse(readFileSync(settingsPath(), 'utf8'))
    cached = {
      matrixColor: /^#[0-9a-f]{6}$/i.test(raw.matrixColor) ? raw.matrixColor : DEFAULTS.matrixColor,
      animal: ANIMALS.includes(raw.animal) ? raw.animal : DEFAULTS.animal,
      launchAtLogin: typeof raw.launchAtLogin === 'boolean' ? raw.launchAtLogin : DEFAULTS.launchAtLogin,
      theme: THEME_IDS.includes(raw.theme) ? raw.theme : DEFAULTS.theme,
      ringStyle: RING_STYLE_IDS.includes(raw.ringStyle) ? raw.ringStyle : DEFAULTS.ringStyle,
      hideInVSCode: typeof raw.hideInVSCode === 'boolean' ? raw.hideInVSCode : DEFAULTS.hideInVSCode,
      bubblePos: validPos(raw.bubblePos)
    }
  } catch {
    cached = { ...DEFAULTS }
  }
  return cached
}

export function setSettings(patch: Partial<AppSettings>): AppSettings {
  const next = { ...getSettings(), ...patch }
  if (!/^#[0-9a-f]{6}$/i.test(next.matrixColor)) next.matrixColor = DEFAULTS.matrixColor
  if (!ANIMALS.includes(next.animal)) next.animal = DEFAULTS.animal
  if (!THEME_IDS.includes(next.theme)) next.theme = DEFAULTS.theme
  if (!RING_STYLE_IDS.includes(next.ringStyle)) next.ringStyle = DEFAULTS.ringStyle
  next.bubblePos = validPos(next.bubblePos)
  cached = next
  try {
    writeFileSync(settingsPath(), JSON.stringify(next, null, 2))
  } catch {
    // read-only disk etc. — keep in-memory settings
  }
  applyLoginItem(next)
  return next
}

export function applyLoginItem(s: AppSettings = getSettings()): void {
  // no-op in dev (would register the Electron binary itself)
  if (!app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: s.launchAtLogin })
}
