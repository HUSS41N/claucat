import { EventEmitter } from 'node:events'
import { randomUUID } from 'node:crypto'
import type { PermissionResult } from '@anthropic-ai/claude-agent-sdk'
import type { ChatEvent } from '../shared/types'

// the SDK is ESM-only; the main bundle is CJS, so load it lazily
async function loadSdk(): Promise<typeof import('@anthropic-ai/claude-agent-sdk')> {
  return import('@anthropic-ai/claude-agent-sdk')
}

const PERMISSION_TIMEOUT_MS = 5 * 60_000

function friendlyError(raw: string): string {
  if (/prompt is too long|context window|too many tokens|input length.*exceed/i.test(raw)) {
    return 'This session’s history is too large to resume from the bubble. Start a fresh session in this project (run `claude` in its folder) and chat with that one instead.'
  }
  return raw
}

/**
 * Sends messages into existing Claude Code sessions via the Agent SDK
 * (`resume`). Streams progress back as ChatEvents and forwards tool
 * permission requests to the renderer.
 */
export class ChatBridge extends EventEmitter {
  private active = new Set<string>()
  private pendingPermissions = new Map<string, (allow: boolean) => void>()

  isBusy(sessionId: string): boolean {
    return this.active.has(sessionId)
  }

  respondPermission(requestId: string, allow: boolean): void {
    this.pendingPermissions.get(requestId)?.(allow)
  }

  async send(sessionId: string, cwd: string, prompt: string): Promise<void> {
    if (this.active.has(sessionId)) {
      this.emitEvent({ type: 'done', sessionId, ok: false, error: 'A message is already in flight for this session.' })
      return
    }
    this.active.add(sessionId)
    this.emitEvent({ type: 'started', sessionId })
    try {
      const { query } = await loadSdk()
      const stream = query({
        prompt,
        options: {
          resume: sessionId,
          cwd: cwd || undefined,
          permissionMode: 'default',
          canUseTool: async (toolName, input): Promise<PermissionResult> => {
            const allowed = await this.askPermission(sessionId, toolName, input)
            return allowed
              ? { behavior: 'allow', updatedInput: input }
              : { behavior: 'deny', message: 'Denied from GlyphCat' }
          }
        }
      })
      for await (const message of stream) {
        if (message.type === 'system' && message.subtype === 'init') {
          const newId = (message as any).session_id
          if (newId && newId !== sessionId) {
            this.emitEvent({ type: 'redirect', sessionId, newSessionId: newId })
          }
        } else if (message.type === 'assistant') {
          for (const block of message.message.content ?? []) {
            if (block.type === 'text' && block.text) {
              this.emitEvent({ type: 'text', sessionId, text: block.text })
            } else if (block.type === 'tool_use') {
              this.emitEvent({ type: 'tool', sessionId, toolName: block.name })
            }
          }
        } else if (message.type === 'result') {
          const ok = message.subtype === 'success'
          const raw =
            (message as any).result || (message as any).error || message.subtype.replace(/_/g, ' ')
          this.emitEvent({
            type: 'done',
            sessionId,
            ok,
            error: ok ? undefined : friendlyError(String(raw))
          })
        }
      }
    } catch (err: any) {
      this.emitEvent({ type: 'done', sessionId, ok: false, error: friendlyError(err?.message ?? String(err)) })
    } finally {
      this.active.delete(sessionId)
    }
  }

  private askPermission(sessionId: string, toolName: string, input: unknown): Promise<boolean> {
    return new Promise((resolve) => {
      const requestId = randomUUID()
      const timer = setTimeout(() => {
        this.pendingPermissions.delete(requestId)
        resolve(false)
      }, PERMISSION_TIMEOUT_MS)
      this.pendingPermissions.set(requestId, (allow) => {
        clearTimeout(timer)
        this.pendingPermissions.delete(requestId)
        resolve(allow)
      })
      let inputPreview = ''
      try {
        inputPreview = JSON.stringify(input, null, 1).slice(0, 400)
      } catch {
        inputPreview = String(input)
      }
      this.emitEvent({ type: 'permission', sessionId, requestId, toolName, inputPreview })
    })
  }

  private emitEvent(event: ChatEvent): void {
    this.emit('chat', event)
  }
}
