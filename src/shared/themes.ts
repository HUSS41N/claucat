export interface Theme {
  id: string
  name: string
  bg: string
  bgSoft: string
  text: string
  textDim: string
  accent: string
  light?: boolean
}

// famous editor/GitHub themes
export const THEMES: Theme[] = [
  { id: 'glyph', name: 'Glyph (default)', bg: '#1c1c21', bgSoft: '#26262d', text: '#ececf1', textDim: '#9a9aa5', accent: '#d97757' },
  { id: 'github-dark', name: 'GitHub Dark', bg: '#0d1117', bgSoft: '#161b22', text: '#e6edf3', textDim: '#8b949e', accent: '#58a6ff' },
  { id: 'github-light', name: 'GitHub Light', bg: '#ffffff', bgSoft: '#f6f8fa', text: '#1f2328', textDim: '#656d76', accent: '#0969da', light: true },
  { id: 'dracula', name: 'Dracula', bg: '#282a36', bgSoft: '#343746', text: '#f8f8f2', textDim: '#8b93c7', accent: '#bd93f9' },
  { id: 'nord', name: 'Nord', bg: '#2e3440', bgSoft: '#3b4252', text: '#eceff4', textDim: '#94a3b8', accent: '#88c0d0' },
  { id: 'monokai', name: 'Monokai', bg: '#272822', bgSoft: '#32332b', text: '#f8f8f2', textDim: '#a59f85', accent: '#a6e22e' },
  { id: 'one-dark', name: 'One Dark', bg: '#282c34', bgSoft: '#2c313a', text: '#abb2bf', textDim: '#5c6370', accent: '#61afef' },
  { id: 'solarized-dark', name: 'Solarized Dark', bg: '#002b36', bgSoft: '#073642', text: '#eee8d5', textDim: '#839496', accent: '#2aa198' },
  { id: 'solarized-light', name: 'Solarized Light', bg: '#fdf6e3', bgSoft: '#eee8d5', text: '#586e75', textDim: '#93a1a1', accent: '#268bd2', light: true },
  { id: 'gruvbox', name: 'Gruvbox', bg: '#282828', bgSoft: '#3c3836', text: '#ebdbb2', textDim: '#a89984', accent: '#fabd2f' },
  { id: 'tokyo-night', name: 'Tokyo Night', bg: '#1a1b26', bgSoft: '#24283b', text: '#c0caf5', textDim: '#565f89', accent: '#7aa2f7' },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', bg: '#1e1e2e', bgSoft: '#313244', text: '#cdd6f4', textDim: '#7f849c', accent: '#cba6f7' },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte', bg: '#eff1f5', bgSoft: '#e6e9ef', text: '#4c4f69', textDim: '#8c8fa1', accent: '#8839ef', light: true },
  { id: 'ayu-dark', name: 'Ayu Dark', bg: '#0a0e14', bgSoft: '#131721', text: '#b3b1ad', textDim: '#626a73', accent: '#ffb454' },
  { id: 'night-owl', name: 'Night Owl', bg: '#011627', bgSoft: '#0b2942', text: '#d6deeb', textDim: '#637777', accent: '#82aaff' },
  { id: 'rose-pine', name: 'Rosé Pine', bg: '#191724', bgSoft: '#26233a', text: '#e0def4', textDim: '#908caa', accent: '#ebbcba' },
  { id: 'synthwave-84', name: "Synthwave '84", bg: '#262335', bgSoft: '#34294f', text: '#f4eee4', textDim: '#848bbd', accent: '#ff7edb' },
  { id: 'everforest', name: 'Everforest', bg: '#2d353b', bgSoft: '#343f44', text: '#d3c6aa', textDim: '#859289', accent: '#a7c080' },
  { id: 'cobalt2', name: 'Cobalt2', bg: '#193549', bgSoft: '#1f4662', text: '#ffffff', textDim: '#8fa5b8', accent: '#ffc600' },
  { id: 'high-contrast', name: 'High Contrast', bg: '#000000', bgSoft: '#121212', text: '#ffffff', textDim: '#b0b0b0', accent: '#00ff9c' }
]

export interface RingStyle {
  id: string
  name: string
}

// pixel-ring loading animation styles
export const RING_STYLES: RingStyle[] = [
  { id: 'chase', name: 'Chase' },
  { id: 'comet', name: 'Comet' },
  { id: 'dual', name: 'Dual comet' },
  { id: 'orbit', name: 'Orbit' },
  { id: 'blink', name: 'Blink' },
  { id: 'alternate', name: 'Alternate' },
  { id: 'breathe', name: 'Breathe' },
  { id: 'sparkle', name: 'Sparkle' },
  { id: 'wave', name: 'Wave' },
  { id: 'spiral', name: 'Spiral' },
  { id: 'heartbeat', name: 'Heartbeat' },
  { id: 'dash', name: 'Ticker' }
]

export const THEME_IDS = THEMES.map((t) => t.id)
export const RING_STYLE_IDS = RING_STYLES.map((r) => r.id)
