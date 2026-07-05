import type { SessionSummary, SessionState } from '../../../shared/types'
import { WalkingCat } from './WalkingCat'

interface Props {
  sessions: SessionSummary[]
  half: boolean
  onToggleHalf: () => void
  onSelect: (id: string) => void
  onSettings: () => void
  onCollapse: () => void
}

const STATE_LABEL: Record<SessionState, string> = {
  running: 'running',
  waiting: 'needs input',
  idle: 'idle',
  stale: 'stale'
}

function ago(ts: number): string {
  const s = Math.max(0, (Date.now() - ts) / 1000)
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  return `${Math.floor(s / 86400)}d`
}

export function SessionList({ sessions, half, onToggleHalf, onSelect, onSettings, onCollapse }: Props): JSX.Element {
  const visible = sessions.filter((s) => s.state !== 'stale')
  return (
    <>
      <header className="panel-header header-walk">
        <span className="panel-title">Sessions</span>
        <WalkingCat />
        <button
          className="icon-btn"
          onClick={onToggleHalf}
          title={half ? 'Back to compact panel' : 'Split screen: panel right, your app left'}
        >
          {half ? '◫' : '◧'}
        </button>
        <button className="icon-btn" onClick={onSettings} title="Settings">
          ⚙
        </button>
        <button
          className="icon-btn"
          onClick={() => window.overlay.snooze(30)}
          title="Snooze bubble for 30 min (tray menu for longer)"
        >
          💤
        </button>
        <button className="icon-btn" onClick={onCollapse} title="Collapse">
          ─
        </button>
      </header>
      <div className="list">
        {visible.length === 0 && (
          <div className="empty">
            No recent sessions.
            <br />
            Start one with <code>claude</code> in a terminal — it will appear here live.
          </div>
        )}
        {visible.map((s) => (
          <button key={s.id} className="session-row" onClick={() => onSelect(s.id)}>
            <span className={`dot dot-${s.state}`} />
            <span className="session-main">
              <span className="session-top">
                <span className="session-project">{s.projectName}</span>
                {s.gitBranch && <span className="session-branch">{s.gitBranch}</span>}
                <span className="session-time">{ago(s.lastActivity)}</span>
              </span>
              <span className="session-title">{s.title}</span>
              <span className="session-last">
                <em>{STATE_LABEL[s.state]}</em> · {s.lastMessage}
              </span>
            </span>
          </button>
        ))}
      </div>
    </>
  )
}
