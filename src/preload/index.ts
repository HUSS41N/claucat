import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import type {
  OverlayApi,
  SessionSummary,
  TranscriptEntry,
  ChatEvent,
  ViewMode,
  ApprovalRequest
} from '../shared/types'

function subscribe<T extends unknown[]>(channel: string, cb: (...args: T) => void): () => void {
  const listener = (_e: IpcRendererEvent, ...args: unknown[]) => cb(...(args as T))
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: OverlayApi = {
  getSessions: () => ipcRenderer.invoke('sessions:get'),
  onSessions: (cb) => subscribe<[SessionSummary[]]>('sessions', cb),
  openSession: (sessionId) => ipcRenderer.invoke('session:open', sessionId),
  onTranscriptAppend: (cb) => subscribe<[string, TranscriptEntry[]]>('transcript-append', cb),
  sendMessage: (sessionId, text) => ipcRenderer.send('chat:send', sessionId, text),
  onChat: (cb) => subscribe<[ChatEvent]>('chat', cb),
  respondPermission: (requestId, allow) => ipcRenderer.send('chat:permission', requestId, allow),
  onApproval: (cb) => subscribe<[ApprovalRequest]>('approval', cb),
  onApprovalResolved: (cb) => subscribe<[string]>('approval-resolved', cb),
  respondApproval: (requestId, allow) => ipcRenderer.send('approval:respond', requestId, allow),
  openInEditor: (sessionId) => ipcRenderer.send('session:editor', sessionId),
  snooze: (minutes) => ipcRenderer.send('snooze', minutes),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  loginClaude: () => ipcRenderer.send('claude:login'),
  dragStart: () => ipcRenderer.send('drag:start'),
  dragMove: (dx, dy) => ipcRenderer.send('drag:move', dx, dy),
  setView: (view: ViewMode) => ipcRenderer.send('view:set', view),
  hooksStatus: () => ipcRenderer.invoke('hooks:status'),
  installHooks: () => ipcRenderer.invoke('hooks:install')
}

contextBridge.exposeInMainWorld('overlay', api)
