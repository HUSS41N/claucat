import { readFile, writeFile, copyFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { HOOK_PORT } from './hook-server'

const SETTINGS_PATH = join(homedir(), '.claude', 'settings.json')
const MARKER = 'claude-overlay'

const EVENT_COMMAND =
  `curl -s -m 2 -X POST -H 'Content-Type: application/json' --data-binary @- ` +
  `http://127.0.0.1:${HOOK_PORT}/event >/dev/null 2>&1 || true # ${MARKER}`

// blocks the permission dialog and prints the overlay's allow/deny verdict as
// hook output; on timeout/refused-connection it prints nothing and the normal
// terminal dialog appears
const PERMISSION_COMMAND =
  `curl -s -m 120 -X POST -H 'Content-Type: application/json' --data-binary @- ` +
  `http://127.0.0.1:${HOOK_PORT}/permission 2>/dev/null || true # ${MARKER}`

const HOOK_COMMANDS: Record<string, string> = {
  SessionStart: EVENT_COMMAND,
  Stop: EVENT_COMMAND,
  Notification: EVENT_COMMAND,
  SessionEnd: EVENT_COMMAND,
  PermissionRequest: PERMISSION_COMMAND
}
const HOOK_EVENTS = Object.keys(HOOK_COMMANDS)

function hasOverlayHook(eventHooks: unknown): boolean {
  if (!Array.isArray(eventHooks)) return false
  return eventHooks.some(
    (m: any) =>
      Array.isArray(m?.hooks) &&
      m.hooks.some((h: any) => typeof h?.command === 'string' && h.command.includes(MARKER))
  )
}

export async function hooksInstalled(): Promise<boolean> {
  try {
    const settings = JSON.parse(await readFile(SETTINGS_PATH, 'utf8'))
    return HOOK_EVENTS.every((ev) => hasOverlayHook(settings?.hooks?.[ev]))
  } catch {
    return false
  }
}

/**
 * Idempotently merge our curl hooks into ~/.claude/settings.json.
 * Existing hooks are preserved; a .claude-overlay.bak backup is written first.
 */
export async function installHooks(): Promise<{ ok: boolean; error?: string }> {
  let settings: any = {}
  let existed = false
  try {
    settings = JSON.parse(await readFile(SETTINGS_PATH, 'utf8'))
    existed = true
    if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) {
      return { ok: false, error: 'settings.json is not a JSON object; not touching it' }
    }
  } catch (err: any) {
    if (err?.code !== 'ENOENT') {
      return { ok: false, error: `could not parse settings.json: ${err?.message}` }
    }
  }

  if (existed) {
    try {
      await copyFile(SETTINGS_PATH, SETTINGS_PATH + '.claude-overlay.bak')
    } catch (err: any) {
      return { ok: false, error: `backup failed, aborting: ${err?.message}` }
    }
  }

  settings.hooks = settings.hooks ?? {}
  for (const ev of HOOK_EVENTS) {
    const eventHooks = Array.isArray(settings.hooks[ev]) ? settings.hooks[ev] : []
    if (!hasOverlayHook(eventHooks)) {
      eventHooks.push({ hooks: [{ type: 'command', command: HOOK_COMMANDS[ev] }] })
    }
    settings.hooks[ev] = eventHooks
  }

  try {
    await writeFile(SETTINGS_PATH, JSON.stringify(settings, null, 2) + '\n', 'utf8')
    return { ok: true }
  } catch (err: any) {
    return { ok: false, error: err?.message }
  }
}

/** Remove only entries carrying our marker; leave everything else untouched. */
export async function uninstallHooks(): Promise<{ ok: boolean; error?: string }> {
  let settings: any
  try {
    settings = JSON.parse(await readFile(SETTINGS_PATH, 'utf8'))
  } catch {
    return { ok: true } // nothing to remove
  }
  if (!settings?.hooks) return { ok: true }
  for (const ev of Object.keys(settings.hooks)) {
    if (!Array.isArray(settings.hooks[ev])) continue
    settings.hooks[ev] = settings.hooks[ev]
      .map((m: any) => {
        if (!Array.isArray(m?.hooks)) return m
        const kept = m.hooks.filter(
          (h: any) => !(typeof h?.command === 'string' && h.command.includes(MARKER))
        )
        return { ...m, hooks: kept }
      })
      .filter((m: any) => !Array.isArray(m?.hooks) || m.hooks.length > 0)
    if (settings.hooks[ev].length === 0) delete settings.hooks[ev]
  }
  try {
    await writeFile(SETTINGS_PATH, JSON.stringify(settings, null, 2) + '\n', 'utf8')
    return { ok: true }
  } catch (err: any) {
    return { ok: false, error: err?.message }
  }
}
