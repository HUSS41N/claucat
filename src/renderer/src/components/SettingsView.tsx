import type { AppSettings, Animal } from '../../../shared/types'
import { PixelPet } from './PixelPet'

interface Props {
  settings: AppSettings
  onChange: (patch: Partial<AppSettings>) => void
  onBack: () => void
  onCollapse: () => void
}

const COLORS = ['#ffffff', '#4caf7d', '#e6a23c', '#5ac8fa', '#ff6ec7', '#d97757']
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

        <label className="setting-toggle">
          <input
            type="checkbox"
            checked={settings.launchAtLogin}
            onChange={(e) => onChange({ launchAtLogin: e.target.checked })}
          />
          Launch at login
        </label>
      </div>
    </>
  )
}
