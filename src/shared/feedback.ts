export interface ToolError { summary: string; details?: string; line?: number; column?: number }

export function describeError(summary: string, error: unknown): ToolError {
  const details = error instanceof Error ? error.message : String(error)
  const pos = (error as { loc?: { start?: { line?: number; column?: number } } } | undefined)?.loc?.start
  const match = details.match(/line\s+(\d+)(?:[,\s]+column\s+(\d+))?|\((\d+):(\d+)\)/i)
  return {
    summary, details,
    line: pos?.line ?? (Number(match?.[1] ?? match?.[3]) || undefined),
    column: pos?.column ?? (Number(match?.[2] ?? match?.[4]) || undefined),
  }
}

export async function copyText(text: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text)
  const element = document.createElement('textarea')
  element.value = text
  element.style.position = 'fixed'
  element.style.opacity = '0'
  document.body.append(element)
  element.select()
  try {
    if (!document.execCommand('copy')) throw new Error('剪貼簿無法使用。')
  } finally { element.remove() }
}
