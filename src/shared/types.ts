export type SessionState = 'running' | 'waiting' | 'idle' | 'stale'

export interface SessionSummary {
  id: string
  /** sanitized project dir name under ~/.claude/projects */
  projectDir: string
  /** real working directory recorded in the transcript */
  cwd: string
  projectName: string
  gitBranch?: string
  title: string
  lastMessage: string
  lastRole: 'user' | 'assistant' | ''
  lastActivity: number
  state: SessionState
}

export interface ToolCall {
  name: string
  /** human-readable input summary, e.g. the Bash command or file path */
  detail: string
}

export interface TodoItem {
  content: string
  status: 'pending' | 'in_progress' | 'completed'
}

export interface TranscriptEntry {
  uuid: string
  role: 'user' | 'assistant'
  text: string
  tools: ToolCall[]
  /** extended thinking content, shown collapsed like the VS Code extension */
  thinking?: string
  /** latest TodoWrite checklist in this message */
  todos?: TodoItem[]
  timestamp: number
}

/** a permission hook is blocked waiting for the user's verdict from the bubble */
export interface ApprovalRequest {
  requestId: string
  sessionId: string
  projectName: string
  toolName: string
  detail: string
}

export type ChatEvent =
  | { type: 'started'; sessionId: string }
  | { type: 'text'; sessionId: string; text: string }
  | { type: 'tool'; sessionId: string; toolName: string }
  | { type: 'permission'; sessionId: string; requestId: string; toolName: string; inputPreview: string }
  | { type: 'redirect'; sessionId: string; newSessionId: string }
  | { type: 'done'; sessionId: string; ok: boolean; error?: string }

export type ViewMode = 'bubble' | 'panel' | 'half'

export type Animal = 'cat' | 'dog' | 'bunny' | 'fox'

export interface AppSettings {
  matrixColor: string
  animal: Animal
  launchAtLogin: boolean
  theme: string
  ringStyle: string
  /** auto-hide the bubble while a tracked project's VS Code window is focused */
  hideInVSCode: boolean
  /** last bubble position (any display) — restored on launch; null = bottom-right of primary */
  bubblePos: { x: number; y: number } | null
}

export interface OverlayApi {
  getSessions(): Promise<SessionSummary[]>
  onSessions(cb: (sessions: SessionSummary[]) => void): () => void
  openSession(sessionId: string): Promise<TranscriptEntry[]>
  onTranscriptAppend(cb: (sessionId: string, entries: TranscriptEntry[]) => void): () => void
  sendMessage(sessionId: string, text: string): void
  onChat(cb: (event: ChatEvent) => void): () => void
  respondPermission(requestId: string, allow: boolean): void
  onApproval(cb: (req: ApprovalRequest) => void): () => void
  onApprovalResolved(cb: (requestId: string) => void): () => void
  respondApproval(requestId: string, allow: boolean): void
  openInEditor(sessionId: string): void
  snooze(minutes: number): void
  getSettings(): Promise<AppSettings>
  setSettings(patch: Partial<AppSettings>): Promise<AppSettings>
  loginClaude(): void
  dragStart(): void
  dragMove(dx: number, dy: number): void
  setView(view: ViewMode): void
  hooksStatus(): Promise<boolean>
  installHooks(): Promise<{ ok: boolean; error?: string }>
}
