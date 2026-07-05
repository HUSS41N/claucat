/** One-line human-readable summary of a tool call's input. */
export function summarizeToolInput(name: string, input: unknown): string {
  const i = (input ?? {}) as Record<string, unknown>
  const str = (v: unknown): string => (typeof v === 'string' ? v : '')
  let detail = ''
  switch (name) {
    case 'Bash':
      detail = str(i.command) || str(i.description)
      break
    case 'Read':
    case 'Write':
    case 'Edit':
    case 'NotebookEdit':
      detail = str(i.file_path) || str(i.notebook_path)
      break
    case 'Glob':
    case 'Grep':
      detail = str(i.pattern)
      break
    case 'WebFetch':
    case 'WebSearch':
      detail = str(i.url) || str(i.query)
      break
    case 'Task':
    case 'Agent':
      detail = str(i.description)
      break
    default: {
      // first string field is usually the most descriptive
      for (const v of Object.values(i)) {
        if (typeof v === 'string' && v.trim()) {
          detail = v
          break
        }
      }
    }
  }
  detail = detail.replace(/\s+/g, ' ').trim()
  return detail.length > 200 ? detail.slice(0, 200) + '…' : detail
}
