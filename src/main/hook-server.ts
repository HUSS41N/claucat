import { createServer, Server, ServerResponse } from 'node:http'
import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'

export const HOOK_PORT = 43917
/** answer before the curl in the hook gives up (-m 120) */
const PERMISSION_HOLD_MS = 110_000

export interface HookEvent {
  hookEventName: string
  sessionId: string
  cwd?: string
  message?: string
}

export interface PermissionHookRequest {
  requestId: string
  sessionId: string
  cwd?: string
  toolName: string
  toolInput: unknown
}

/**
 * Tiny localhost server that receives Claude Code hook payloads
 * (posted by the curl command installed in ~/.claude/settings.json).
 */
export class HookServer extends EventEmitter {
  private server: Server | null = null
  private pending = new Map<string, { res: ServerResponse; sessionId: string; timer: NodeJS.Timeout }>()

  start(): Promise<boolean> {
    return new Promise((resolve) => {
      const server = createServer((req, res) => {
        if (req.method !== 'POST' || (req.url !== '/event' && req.url !== '/permission')) {
          res.writeHead(404).end()
          return
        }
        let body = ''
        req.on('data', (c) => {
          body += c
          if (body.length > 256 * 1024) req.destroy()
        })
        req.on('end', () => {
          let payload: any = null
          try {
            payload = JSON.parse(body)
          } catch {
            // malformed payload — ignore
          }
          if (req.url === '/permission' && payload?.session_id) {
            this.holdPermission(res, payload)
            return
          }
          res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}')
          if (payload?.session_id && req.url === '/event') {
            const event: HookEvent = {
              hookEventName: payload.hook_event_name ?? '',
              sessionId: payload.session_id,
              cwd: payload.cwd,
              message: payload.message
            }
            this.emit('hook', event)
          }
        })
      })
      server.on('error', () => resolve(false)) // port taken (another instance) — degrade to mtime heuristics
      server.listen(HOOK_PORT, '127.0.0.1', () => resolve(true))
      this.server = server
    })
  }

  stop(): void {
    for (const id of [...this.pending.keys()]) this.respondPermission(id, null)
    this.server?.close()
  }

  /**
   * Hold the PermissionRequest hook's HTTP request open until the user
   * decides in the overlay (or we time out and let the terminal dialog show).
   */
  private holdPermission(res: ServerResponse, payload: any): void {
    const requestId = randomUUID()
    const sessionId = payload.session_id as string
    const timer = setTimeout(() => this.respondPermission(requestId, null), PERMISSION_HOLD_MS)
    this.pending.set(requestId, { res, sessionId, timer })
    // curl gave up or the session was interrupted — clean up the card
    res.on('close', () => {
      const p = this.pending.get(requestId)
      if (p) {
        clearTimeout(p.timer)
        this.pending.delete(requestId)
        this.emit('permission-resolved', requestId, sessionId)
      }
    })
    const request: PermissionHookRequest = {
      requestId,
      sessionId,
      cwd: payload.cwd,
      toolName: payload.tool_name ?? 'tool',
      toolInput: payload.tool_input
    }
    this.emit('permission', request)
  }

  /** allow=true/false answers the prompt; null = no opinion (normal terminal dialog) */
  respondPermission(requestId: string, allow: boolean | null): void {
    const p = this.pending.get(requestId)
    if (!p) return
    clearTimeout(p.timer)
    this.pending.delete(requestId)
    const body =
      allow === null
        ? {}
        : {
            hookSpecificOutput: {
              hookEventName: 'PermissionRequest',
              decision: { behavior: allow ? 'allow' : 'deny' }
            }
          }
    try {
      p.res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
    } catch {
      // connection already gone
    }
    this.emit('permission-resolved', requestId, p.sessionId)
  }
}
