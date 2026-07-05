import { useEffect, useRef, useState } from 'react'
import type { SessionSummary, TranscriptEntry, ChatEvent } from '../../../shared/types'

const WORKING_WORDS = ['Thinking', 'Scheming', 'Brewing', 'Pondering', 'Cooking', 'Vibing', 'Noodling']

interface Props {
  session: SessionSummary
  half: boolean
  onToggleHalf: () => void
  onBack: () => void
  onCollapse: () => void
}

interface PermissionRequest {
  requestId: string
  toolName: string
  inputPreview: string
}

export function ChatView({ session, half, onToggleHalf, onBack, onCollapse }: Props): JSX.Element {
  const [entries, setEntries] = useState<TranscriptEntry[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [permission, setPermission] = useState<PermissionRequest | null>(null)
  const [wordIdx, setWordIdx] = useState(0)
  const bottomRef = useRef<HTMLDivElement>(null)

  const working = session.state === 'running' || sending
  useEffect(() => {
    if (!working) return
    const t = setInterval(() => setWordIdx((i) => (i + 1) % WORKING_WORDS.length), 2500)
    return () => clearInterval(t)
  }, [working])

  useEffect(() => {
    setEntries([])
    window.overlay.openSession(session.id).then(setEntries)
    const offAppend = window.overlay.onTranscriptAppend((sessionId, fresh) => {
      if (sessionId === session.id) setEntries((prev) => [...prev, ...fresh])
    })
    const offChat = window.overlay.onChat((event: ChatEvent) => {
      if (event.sessionId !== session.id) return
      if (event.type === 'started') {
        setSending(true)
        setStatus('Claude is working…')
      } else if (event.type === 'tool') {
        setStatus(`⚙ ${event.toolName}`)
      } else if (event.type === 'permission') {
        setPermission({ requestId: event.requestId, toolName: event.toolName, inputPreview: event.inputPreview })
        setStatus(null)
      } else if (event.type === 'done') {
        setSending(false)
        setPermission(null)
        setStatus(event.ok ? null : `⚠ ${event.error ?? 'failed'}`)
      }
    })
    return () => {
      offAppend()
      offChat()
    }
  }, [session.id])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [entries.length, status, permission])

  const busyInTerminal = session.state === 'running' && !sending
  const canSend = !sending && !busyInTerminal && draft.trim().length > 0

  const send = (): void => {
    if (!canSend) return
    window.overlay.sendMessage(session.id, draft.trim())
    setDraft('')
  }

  const respond = (allow: boolean): void => {
    if (!permission) return
    window.overlay.respondPermission(permission.requestId, allow)
    setPermission(null)
    setStatus(allow ? 'Allowed — Claude is working…' : 'Denied')
  }

  return (
    <>
      <header className="panel-header">
        <button className="icon-btn" onClick={onBack} title="Back">
          ‹
        </button>
        <span className="panel-title chat-title">
          <span className={`dot dot-${session.state}`} />
          {session.projectName}
        </span>
        <button
          className="icon-btn"
          onClick={onToggleHalf}
          title={half ? 'Back to compact panel' : 'Split screen: panel right, your app left'}
        >
          {half ? '◫' : '◧'}
        </button>
        <button
          className="icon-btn"
          onClick={() => window.overlay.openInEditor(session.id)}
          title="Open this project in VS Code"
        >
          ⧉
        </button>
        <button className="icon-btn" onClick={onCollapse} title="Collapse">
          ─
        </button>
      </header>

      <div className="terminal-note">
        Replies from here are saved into this session’s history, but won’t show up in its already-open
        terminal window.
      </div>

      <div className="messages">
        {entries.map((e) => (
          <div key={e.uuid} className={`msg msg-${e.role}`}>
            {e.thinking && (
              <details className="thinking">
                <summary>✻ Thought</summary>
                <div className="thinking-body">{e.thinking}</div>
              </details>
            )}
            {e.todos && (
              <div className="todo-card">
                {e.todos.map((t, i) => (
                  <div key={i} className={`todo-item todo-${t.status}`}>
                    <span className="todo-mark">
                      {t.status === 'completed' ? '☑' : t.status === 'in_progress' ? '◐' : '☐'}
                    </span>
                    {t.content}
                  </div>
                ))}
              </div>
            )}
            {e.tools.map((t, i) => (
              <div key={i} className="msg-tools">
                ⚙ <strong>{t.name}</strong>
                {t.detail && <code className="msg-tool-detail">{t.detail}</code>}
              </div>
            ))}
            {e.text && <div className="msg-text">{e.text}</div>}
          </div>
        ))}
        {working && !permission && (
          <div className="status-line">
            ✳ {WORKING_WORDS[wordIdx]}…
            {(() => {
              const last = entries[entries.length - 1]
              const tool = last?.tools[last.tools.length - 1]
              return tool ? ` (${tool.name}${tool.detail ? `: ${tool.detail.slice(0, 60)}` : ''})` : ''
            })()}
          </div>
        )}
        {status && !working && <div className="status-line">{status}</div>}
        {permission && (
          <div className="permission-card">
            <div className="permission-head">Claude wants to use “{permission.toolName}”</div>
            <pre className="permission-input">{permission.inputPreview}</pre>
            <div className="permission-actions">
              <button className="btn btn-allow" onClick={() => respond(true)}>
                Allow
              </button>
              <button className="btn btn-deny" onClick={() => respond(false)}>
                Deny
              </button>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <footer className="composer">
        {busyInTerminal && (
          <div className="composer-note">Session is running in its terminal — wait for it to go idle.</div>
        )}
        <div className="composer-row">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            placeholder={busyInTerminal ? 'Claude is busy…' : 'Message this session…'}
            disabled={sending || busyInTerminal}
            rows={2}
          />
          <button className="btn btn-send" onClick={send} disabled={!canSend}>
            ↑
          </button>
        </div>
      </footer>
    </>
  )
}
