<div align="center">

# 🐈‍⬛ ClauCat

**A glyph-matrix pixel cat that floats above everything and babysits your Claude Code sessions.**

*Browse. Slack. Watch YouTube. Your agents keep working — and when they need you, the cat blinks.*

`⬛⬜⬛` &nbsp; Nothing-phone-style LED pet &nbsp;·&nbsp; approve permissions from anywhere &nbsp;·&nbsp; chat with any session &nbsp;·&nbsp; macOS

Created by **Md Hussain** ([@HUSS41N](https://github.com/HUSS41N))

</div>

---

## Why

Claude Code runs long agentic sessions in your terminal or VS Code. You switch to the browser, and… did it finish? Is it stuck waiting for you to press *Allow*? ClauCat is a tiny always-on-top bubble in the corner of your screen — above Chrome, Slack, everything, on every Space and fullscreen app — that answers those questions without you ever tabbing back.

## Features

### 👁 Live session tracking
Discovers **every** Claude Code session on your machine (any terminal, any VS Code window) by tailing `~/.claude/projects/**/*.jsonl`, and streams transcripts in real time — messages, thinking blocks (collapsed, VS-Code-extension style), todo checklists, and every tool call with its actual command (`⚙ Bash — npm test`).

### ✅ Approve permissions from the bubble
The headline feature. When a session hits a permission prompt, ClauCat intercepts it via a blocking `PermissionRequest` hook:

- macOS notification with the exact command Claude wants to run
- Allow / Deny card in the bubble — your click answers the **terminal** session
- ignore it and the normal terminal dialog appears after a timeout — nothing ever gets stuck
- zero overhead on auto-allowed tools (the hook only fires when a dialog would actually appear)

### 💬 Chat with any session
Send follow-ups to any idle session straight from the bubble (Claude Agent SDK session resume — replies land in the same session history). Tool permission prompts for bubble-initiated turns appear inline.

### 🐱 The glyph pet
A 12×12 LED-matrix pet on a black circle, straight off the back of a Nothing phone. It sits calm when idle; while a session is working it **thinks** — shimmering pixels, wandering eyes, the occasional blink — with a pixelated progress ring chasing around the bubble. Amber ring = a session needs you.

Pick your pet (**cat / dog / bunny / fox**), your matrix color, one of **12 loading animations**, and one of **20 editor themes** (GitHub Dark/Light, Dracula, Nord, Tokyo Night, Catppuccin, Gruvbox, Synthwave '84, …) in Settings. There's also a tiny pixel cat that strolls across the panel header, because why not.

### ⚡ Built for doing other things
That's the whole point: keep working, browsing, or slacking while Claude grinds — and stay in control.

- **Half-screen split** (◧): the panel takes the right half of your display and ClauCat moves the app you were just using to the left half — instant monitor-while-you-work layout
- **Auto-hide**: when you focus the VS Code window of a tracked project, the bubble disappears (you're already looking at it) — toggleable in Settings
- **Snooze**: 30 min from the panel; 30 min / 1 h / 3 h from the tray; snoozing also mutes notifications
- **Draggable**: grab the bubble (or the ring around it) and put it anywhere — it can't fall off the screen
- **Jump to VS Code** (⧉): opens/focuses that session's project window
- Menu-bar app, no Dock icon, launches at login (toggleable)

## Install

```bash
git clone https://github.com/HUSS41N/claucat
cd claucat
npm install
npm run dist        # builds ClauCat-<version>-arm64.dmg into dist/
```

Open the `.dmg`, drag **ClauCat** to Applications, launch. On first run it merges its hooks into `~/.claude/settings.json` (a backup is written; *Uninstall hooks* in the tray menu removes only ClauCat's entries). Sessions started **after** install fire the hooks.

For two-way chat you need the `claude` CLI on your PATH (there's a *Log in to Claude* button in Settings).

### Development

```bash
npm run dev         # hot-reloading dev build
npm run typecheck
```

> Launching from a terminal that lives inside VS Code/Claude Code? Prefix with `env -u ELECTRON_RUN_AS_NODE` — that variable leaks into child Electrons and makes them run as plain Node.

## How it works

```
┌─ terminal / VS Code ────────┐        ┌─ ClauCat ───────────────────────┐
│  claude (interactive)       │        │  Electron menu-bar app          │
│   ├─ writes JSONL transcript ─────────▶ chokidar tail → live UI        │
│   ├─ Stop/Notification hook ──curl───▶ localhost:43917 → notifications │
│   └─ PermissionRequest hook ──curl───▶ held open → Allow/Deny → verdict│
│                             │        │  Agent SDK resume ◀─ bubble chat │
└─────────────────────────────┘        └─────────────────────────────────┘
```

- **Transcripts**: parsed defensively from `~/.claude/projects/<project>/<session>.jsonl` (the format is internal to Claude Code and may change)
- **Status**: hook events give instant running / needs-input / idle state; file mtime is the fallback
- **Remote approval**: the `PermissionRequest` hook blocks while ClauCat holds the HTTP request; the hook's stdout JSON returns `{"decision": {"behavior": "allow"}}` to Claude Code
- **Chat**: `@anthropic-ai/claude-agent-sdk` `query({ options: { resume: <sessionId> } })` — headless turns append to the same session

## Honest limitations

- Replies sent from the bubble **won't render inside an already-open terminal UI** (there's no API to type into a live TUI) — they're saved to the session history and visible on next resume
- Very large sessions can exceed the context window on headless resume ("prompt is too long") — start a fresh session in that project instead
- macOS only for now. Unsigned builds: right-click → Open on first launch if you downloaded the dmg

## License

MIT © [Md Hussain (HUSS41N)](https://github.com/HUSS41N) — do whatever, no warranty. Not affiliated with Anthropic or Nothing.
