import { EventEmitter } from 'node:events'
import { createReadStream } from 'node:fs'
import { readdir, stat, open } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { homedir } from 'node:os'
import { join, basename } from 'node:path'
import chokidar, { FSWatcher } from 'chokidar'
import type { SessionSummary, SessionState, TranscriptEntry, ToolCall, TodoItem } from '../shared/types'
import { summarizeToolInput } from './tool-summary'

const PROJECTS_DIR = join(homedir(), '.claude', 'projects')
/** ignore sessions older than this on the initial scan */
const SCAN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
/** a growing transcript newer than this counts as running even without hook events */
const RUNNING_WINDOW_MS = 30_000
const MAX_FILE_BYTES = 100 * 1024 * 1024
const MAX_ENTRIES = 800

interface SessionRecord {
  summary: SessionSummary
  filePath: string
  entries: TranscriptEntry[]
  byteOffset: number
  partialLine: string
  /** state reported by hooks; overrides the mtime heuristic until it goes stale */
  hookState: SessionState | null
  hookStateAt: number
}

function stripNoise(text: string): string {
  return text
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    .replace(/<command-[a-z-]+>[\s\S]*?<\/command-[a-z-]+>/g, '')
    .replace(/<local-command-[a-z-]+>[\s\S]*?<\/local-command-[a-z-]+>/g, '')
    .trim()
}

function extractEntry(line: string): { entry: TranscriptEntry | null; meta: Partial<SessionSummary> } {
  let obj: any
  try {
    obj = JSON.parse(line)
  } catch {
    return { entry: null, meta: {} }
  }
  const meta: Partial<SessionSummary> = {}
  if (typeof obj?.cwd === 'string') meta.cwd = obj.cwd
  if (typeof obj?.gitBranch === 'string' && obj.gitBranch) meta.gitBranch = obj.gitBranch

  if ((obj?.type !== 'user' && obj?.type !== 'assistant') || obj?.isSidechain || obj?.isMeta) {
    return { entry: null, meta }
  }
  const message = obj.message
  if (!message || (message.role !== 'user' && message.role !== 'assistant')) {
    return { entry: null, meta }
  }

  let text = ''
  let thinking = ''
  let todos: TodoItem[] | undefined
  const tools: ToolCall[] = []
  const content = message.content
  if (typeof content === 'string') {
    text = content
  } else if (Array.isArray(content)) {
    for (const block of content) {
      if (block?.type === 'text' && typeof block.text === 'string') {
        text += (text ? '\n' : '') + block.text
      } else if (block?.type === 'thinking' && typeof block.thinking === 'string' && block.thinking.trim()) {
        thinking += (thinking ? '\n' : '') + block.thinking
      } else if (block?.type === 'tool_use' && typeof block.name === 'string') {
        if (block.name === 'TodoWrite' && Array.isArray(block.input?.todos)) {
          todos = block.input.todos
            .filter((t: any) => typeof t?.content === 'string')
            .map((t: any) => ({
              content: t.content,
              status: t.status === 'completed' || t.status === 'in_progress' ? t.status : 'pending'
            }))
        } else {
          tools.push({ name: block.name, detail: summarizeToolInput(block.name, block.input) })
        }
      }
      // tool_result / image blocks are not rendered
    }
  }
  text = stripNoise(text)
  if (!text && !thinking && !todos && tools.length === 0) return { entry: null, meta }

  return {
    entry: {
      uuid: typeof obj.uuid === 'string' ? obj.uuid : `${obj.timestamp}-${message.role}`,
      role: message.role,
      text,
      tools,
      thinking: thinking || undefined,
      todos,
      timestamp: obj.timestamp ? Date.parse(obj.timestamp) : Date.now()
    },
    meta
  }
}

export class SessionWatcher extends EventEmitter {
  private records = new Map<string, SessionRecord>()
  private watcher: FSWatcher | null = null
  private refreshTimer: NodeJS.Timeout | null = null
  private emitPending = false

  async start(): Promise<void> {
    await this.initialScan()
    this.watcher = chokidar.watch(PROJECTS_DIR, {
      depth: 2,
      ignoreInitial: true,
      awaitWriteFinish: false,
      ignored: (path, stats) => !!stats?.isFile() && !path.endsWith('.jsonl')
    })
    this.watcher.on('add', (path) => this.onFileChange(path))
    this.watcher.on('change', (path) => this.onFileChange(path))
    // periodic re-derive so running → idle transitions show without new writes
    this.refreshTimer = setInterval(() => this.recomputeStates(), 10_000)
    this.emitSessions()
  }

  async stop(): Promise<void> {
    if (this.refreshTimer) clearInterval(this.refreshTimer)
    await this.watcher?.close()
  }

  getSessions(): SessionSummary[] {
    return [...this.records.values()]
      .map((r) => r.summary)
      .sort((a, b) => b.lastActivity - a.lastActivity)
  }

  getTranscript(sessionId: string): TranscriptEntry[] {
    return this.records.get(sessionId)?.entries ?? []
  }

  getRecordInfo(sessionId: string): { cwd: string } | null {
    const rec = this.records.get(sessionId)
    return rec ? { cwd: rec.summary.cwd } : null
  }

  /** hook events give authoritative state transitions */
  setHookState(sessionId: string, state: SessionState): void {
    const rec = this.records.get(sessionId)
    if (!rec) return
    rec.hookState = state
    rec.hookStateAt = Date.now()
    this.recomputeStates()
  }

  private async initialScan(): Promise<void> {
    let projectDirs: string[] = []
    try {
      projectDirs = await readdir(PROJECTS_DIR)
    } catch {
      return // no Claude Code sessions on this machine yet
    }
    const cutoff = Date.now() - SCAN_WINDOW_MS
    for (const dir of projectDirs) {
      const dirPath = join(PROJECTS_DIR, dir)
      let files: string[] = []
      try {
        files = (await readdir(dirPath)).filter((f) => f.endsWith('.jsonl'))
      } catch {
        continue
      }
      for (const file of files) {
        const filePath = join(dirPath, file)
        try {
          const st = await stat(filePath)
          if (!st.isFile() || st.mtimeMs < cutoff || st.size > MAX_FILE_BYTES) continue
          await this.loadFile(filePath, dir)
        } catch {
          // unreadable file — skip
        }
      }
    }
  }

  private sessionIdFromPath(filePath: string): string {
    return basename(filePath, '.jsonl')
  }

  private async loadFile(filePath: string, projectDir: string): Promise<void> {
    const sessionId = this.sessionIdFromPath(filePath)
    const rec: SessionRecord = {
      filePath,
      entries: [],
      byteOffset: 0,
      partialLine: '',
      hookState: null,
      hookStateAt: 0,
      summary: {
        id: sessionId,
        projectDir,
        cwd: '',
        projectName: projectDir.split('-').pop() || projectDir,
        title: '',
        lastMessage: '',
        lastRole: '',
        lastActivity: 0,
        state: 'stale'
      }
    }
    this.records.set(sessionId, rec)

    await new Promise<void>((resolve) => {
      const stream = createReadStream(filePath, { encoding: 'utf8' })
      const rl = createInterface({ input: stream, crlfDelay: Infinity })
      let bytes = 0
      rl.on('line', (line) => {
        bytes += Buffer.byteLength(line, 'utf8') + 1
        this.ingestLine(rec, line)
      })
      rl.on('close', () => {
        rec.byteOffset = bytes
        resolve()
      })
      stream.on('error', () => resolve())
    })
    this.finalizeSummary(rec)
  }

  private ingestLine(rec: SessionRecord, line: string): TranscriptEntry | null {
    if (!line.trim()) return null
    const { entry, meta } = extractEntry(line)
    if (meta.cwd && !rec.summary.cwd) {
      rec.summary.cwd = meta.cwd
      rec.summary.projectName = basename(meta.cwd)
    }
    if (meta.gitBranch) rec.summary.gitBranch = meta.gitBranch
    if (!entry) return null
    rec.entries.push(entry)
    if (rec.entries.length > MAX_ENTRIES) rec.entries.splice(0, rec.entries.length - MAX_ENTRIES)
    if (!rec.summary.title && entry.role === 'user' && entry.text) {
      rec.summary.title = entry.text.slice(0, 80)
    }
    if (entry.text || entry.tools.length || entry.todos) {
      rec.summary.lastMessage = entry.text
        ? entry.text.slice(0, 120)
        : entry.todos
          ? '📝 updated the todo list'
          : `⚙ ${entry.tools.map((t) => (t.detail ? `${t.name}: ${t.detail}` : t.name)).join(' · ')}`.slice(0, 120)
      rec.summary.lastRole = entry.role
      rec.summary.lastActivity = entry.timestamp
    }
    return entry
  }

  private finalizeSummary(rec: SessionRecord): void {
    if (!rec.summary.title) rec.summary.title = rec.summary.lastMessage || '(no messages)'
    this.deriveState(rec)
  }

  private deriveState(rec: SessionRecord): void {
    const now = Date.now()
    // trust hook state for 5 minutes; a 'waiting' state holds until new activity
    if (rec.hookState && now - rec.hookStateAt < 5 * 60_000) {
      if (rec.hookState === 'waiting' && rec.summary.lastActivity > rec.hookStateAt) {
        rec.hookState = null
      } else {
        rec.summary.state = rec.hookState
        return
      }
    }
    if (now - rec.summary.lastActivity < RUNNING_WINDOW_MS) rec.summary.state = 'running'
    else if (now - rec.summary.lastActivity < SCAN_WINDOW_MS) rec.summary.state = 'idle'
    else rec.summary.state = 'stale'
  }

  private recomputeStates(): void {
    let changed = false
    for (const rec of this.records.values()) {
      const prev = rec.summary.state
      this.deriveState(rec)
      if (rec.summary.state !== prev) changed = true
    }
    if (changed) this.emitSessions()
  }

  private async onFileChange(filePath: string): Promise<void> {
    if (!filePath.endsWith('.jsonl')) return
    const sessionId = this.sessionIdFromPath(filePath)
    let rec = this.records.get(sessionId)
    if (!rec) {
      const projectDir = basename(join(filePath, '..'))
      await this.loadFile(filePath, projectDir)
      rec = this.records.get(sessionId)
      if (!rec) return
      const fresh = this.records.get(sessionId)!
      this.emitSessions()
      if (fresh.entries.length) this.emit('append', sessionId, fresh.entries)
      return
    }
    // incremental read from stored byte offset
    try {
      const st = await stat(filePath)
      if (st.size < rec.byteOffset) {
        // file truncated/rewritten — reload from scratch
        this.records.delete(sessionId)
        await this.loadFile(filePath, rec.summary.projectDir)
        this.emitSessions()
        return
      }
      if (st.size === rec.byteOffset) return
      const fh = await open(filePath, 'r')
      const length = st.size - rec.byteOffset
      const buf = Buffer.alloc(length)
      await fh.read(buf, 0, length, rec.byteOffset)
      await fh.close()
      rec.byteOffset = st.size

      const chunk = rec.partialLine + buf.toString('utf8')
      const lines = chunk.split('\n')
      rec.partialLine = lines.pop() ?? ''
      const fresh: TranscriptEntry[] = []
      for (const line of lines) {
        const entry = this.ingestLine(rec, line)
        if (entry) fresh.push(entry)
      }
      this.deriveState(rec)
      this.emitSessions()
      if (fresh.length) this.emit('append', sessionId, fresh)
    } catch {
      // transient read error — next change event will retry
    }
  }

  private emitSessions(): void {
    // coalesce bursts of change events into one update per tick
    if (this.emitPending) return
    this.emitPending = true
    setImmediate(() => {
      this.emitPending = false
      this.emit('sessions', this.getSessions())
    })
  }
}
