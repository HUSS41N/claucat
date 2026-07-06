import { useEffect, useState, useCallback } from 'react'
import type { SessionSummary, ChatEvent, ApprovalRequest, AppSettings } from '../../shared/types'
import { Bubble } from './components/Bubble'
import { SessionList } from './components/SessionList'
import { ChatView } from './components/ChatView'
import { SettingsView } from './components/SettingsView'
import { THEMES } from '../../shared/themes'

type Screen = 'bubble' | 'list' | 'chat' | 'settings'

const DEFAULT_SETTINGS: AppSettings = {
  matrixColor: '#ffffff',
  animal: 'cat',
  launchAtLogin: true,
  theme: 'glyph',
  ringStyle: 'chase',
  hideInVSCode: true,
  bubblePos: null
}

export function App(): JSX.Element {
  const [screen, setScreen] = useState<Screen>('bubble')
  const [sessions, setSessions] = useState<SessionSummary[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([])
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)

  useEffect(() => {
    window.overlay.getSessions().then(setSessions)
    window.overlay.getSettings().then(setSettings)
    return window.overlay.onSessions(setSessions)
  }, [])

  // matrix color drives the pet pixels and the working ring
  useEffect(() => {
    document.documentElement.style.setProperty('--matrix', settings.matrixColor)
  }, [settings.matrixColor])

  // theme drives the panel palette
  useEffect(() => {
    const t = THEMES.find((th) => th.id === settings.theme) ?? THEMES[0]
    const root = document.documentElement.style
    root.setProperty('--bg', t.bg)
    root.setProperty('--bg-soft', t.bgSoft)
    root.setProperty('--text', t.text)
    root.setProperty('--text-dim', t.textDim)
    root.setProperty('--accent', t.accent)
    root.setProperty('--border', t.light ? 'rgba(0, 0, 0, 0.13)' : 'rgba(255, 255, 255, 0.09)')
  }, [settings.theme])

  const changeSettings = (patch: Partial<AppSettings>): void => {
    setSettings((prev) => ({ ...prev, ...patch }))
    window.overlay.setSettings(patch).then(setSettings)
  }

  useEffect(() => {
    const offReq = window.overlay.onApproval((req) =>
      setApprovals((prev) => (prev.some((a) => a.requestId === req.requestId) ? prev : [...prev, req]))
    )
    const offRes = window.overlay.onApprovalResolved((requestId) =>
      setApprovals((prev) => prev.filter((a) => a.requestId !== requestId))
    )
    return () => {
      offReq()
      offRes()
    }
  }, [])

  const decide = (requestId: string, allow: boolean): void => {
    window.overlay.respondApproval(requestId, allow)
    setApprovals((prev) => prev.filter((a) => a.requestId !== requestId))
  }

  // follow session forks: if a resume created a new session id, switch to it
  useEffect(() => {
    return window.overlay.onChat((event: ChatEvent) => {
      if (event.type === 'redirect' && event.sessionId === activeId) {
        setActiveId(event.newSessionId)
      }
    })
  }, [activeId])

  const [half, setHalf] = useState(false)

  const go = useCallback(
    (next: Screen, sessionId?: string) => {
      if (sessionId !== undefined) setActiveId(sessionId)
      setScreen(next)
      window.overlay.setView(next === 'bubble' ? 'bubble' : half ? 'half' : 'panel')
    },
    [half]
  )

  const toggleHalf = useCallback(() => {
    setHalf((h) => {
      window.overlay.setView(h ? 'panel' : 'half')
      return !h
    })
  }, [])

  // pop the panel open when a session is blocked waiting for an approval
  useEffect(() => {
    if (approvals.length > 0 && screen === 'bubble') go('list')
  }, [approvals.length, screen, go])

  const running = sessions.filter((s) => s.state === 'running').length
  const waiting = sessions.filter((s) => s.state === 'waiting').length + approvals.length

  if (screen === 'bubble') {
    return (
      <Bubble
        running={running}
        waiting={waiting}
        animal={settings.animal}
        ringStyle={settings.ringStyle}
        onOpen={() => go('list')}
      />
    )
  }

  const active = sessions.find((s) => s.id === activeId) ?? null
  return (
    <div className="panel">
      {approvals.length > 0 && (
        <div className="approval-stack">
          {approvals.map((a) => (
            <div key={a.requestId} className="permission-card">
              <div className="permission-head">
                {a.projectName}: allow <strong>{a.toolName}</strong>?
              </div>
              {a.detail && <pre className="permission-input">{a.detail}</pre>}
              <div className="permission-actions">
                <button className="btn btn-allow" onClick={() => decide(a.requestId, true)}>
                  Allow
                </button>
                <button className="btn btn-deny" onClick={() => decide(a.requestId, false)}>
                  Deny
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {screen === 'settings' ? (
        <SettingsView
          settings={settings}
          onChange={changeSettings}
          onBack={() => go('list')}
          onCollapse={() => go('bubble')}
        />
      ) : screen === 'chat' && active ? (
        <ChatView
          session={active}
          half={half}
          onToggleHalf={toggleHalf}
          onBack={() => go('list')}
          onCollapse={() => go('bubble')}
        />
      ) : (
        <SessionList
          sessions={sessions}
          half={half}
          onToggleHalf={toggleHalf}
          onSelect={(id) => go('chat', id)}
          onSettings={() => go('settings')}
          onCollapse={() => go('bubble')}
        />
      )}
    </div>
  )
}
