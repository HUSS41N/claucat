import type { AppSettings, Animal } from '../../../shared/types'
import { THEMES, RING_STYLES } from '../../../shared/themes'
import { PixelPet } from './PixelPet'
import { PixelRing } from './PixelRing'

interface Props {
  settings: AppSettings
  onChange: (patch: Partial<AppSettings>) => void
  onBack: () => void
  onCollapse: () => void
}

const COLORS = ['#ffffff', '#4caf7d', '#e6a23c', '#5ac8fa', '#ff6ec7', '#d97757', '#a6e22e', '#bd93f9']
const ANIMALS: Animal[] = ['cat', 'dog', 'bunny', 'fox']

export function SettingsView({ settings, onChange, onBack, onCollapse }: Props): JSX.Element {
  return (
    <>
      <header className="panel-header">
        <button className="icon-btn" onClick={onBack} title="Back">
          ‹
        </button>
        <span className="panel-title">Settings</span>
        <button className="icon-btn" onClick={onCollapse} title="Collapse">
          ─
        </button>
      </header>
      <div className="settings">
        <section className="setting-card">
          <div className="setting-label">Pet</div>
          <div className="animal-row">
            {ANIMALS.map((a) => (
              <button
                key={a}
                className={`animal-pick ${settings.animal === a ? 'picked' : ''}`}
                onClick={() => onChange({ animal: a })}
                title={a}
              >
                <PixelPet animal={a} active={false} />
                <span className="animal-name">{a}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="setting-card">
          <div className="setting-label">Matrix color</div>
          <div className="color-row">
            {COLORS.map((c) => (
              <button
                key={c}
                className={`color-swatch ${settings.matrixColor.toLowerCase() === c ? 'picked' : ''}`}
                style={{ background: c }}
                onClick={() => onChange({ matrixColor: c })}
                title={c}
              />
            ))}
            <input
              className="color-custom"
              type="color"
              value={settings.matrixColor}
              onChange={(e) => onChange({ matrixColor: e.target.value })}
              title="Custom color"
            />
          </div>
        </section>

        <section className="setting-card">
          <div className="setting-label">Loading animation</div>
          <div className="setting-hint">Previews animate on hover.</div>
          <div className="ring-grid">
            {RING_STYLES.map((r) => (
              <button
                key={r.id}
                className={`ring-pick ${settings.ringStyle === r.id ? 'picked' : ''}`}
                onClick={() => onChange({ ringStyle: r.id })}
                title={r.name}
              >
                <span className="ring-preview">
                  <PixelRing style={r.id} radius={13} mini />
                </span>
                <span className="ring-name">{r.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="setting-card">
          <div className="setting-label">Theme</div>
          <div className="theme-grid">
            {THEMES.map((t) => (
              <button
                key={t.id}
                className={`theme-pick ${settings.theme === t.id ? 'picked' : ''}`}
                style={{
                  background: t.bg,
                  color: t.text,
                  borderColor: settings.theme === t.id ? t.accent : undefined
                }}
                onClick={() => onChange({ theme: t.id })}
                title={t.name}
              >
                <span className="theme-dot" style={{ background: t.accent }} />
                <span className="theme-name">{t.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="setting-card">
          <div className="setting-label">Behavior</div>
          <label className="setting-toggle">
            <input
              type="checkbox"
              checked={settings.hideInVSCode}
              onChange={(e) => onChange({ hideInVSCode: e.target.checked })}
            />
            Hide bubble while I’m in that project’s VS Code window
          </label>
          <label className="setting-toggle">
            <input
              type="checkbox"
              checked={settings.launchAtLogin}
              onChange={(e) => onChange({ launchAtLogin: e.target.checked })}
            />
            Launch at login
          </label>
        </section>

        <section className="setting-card">
          <div className="setting-label">Claude Code</div>
          <button className="btn btn-wide" onClick={() => window.overlay.loginClaude()}>
            Log in to Claude (opens Terminal)
          </button>
          <div className="setting-hint">
            Two-way chat uses your Claude Code CLI credentials. If sends fail with an auth error, log
            in here, then try again.
          </div>
        </section>
      </div>
    </>
  )
}
