export const STORAGE_LIMIT = 500_000
export const FILE_LIMIT = 20_000_000

export function storageKey(tool: string, field: string) {
  return 'bartools:v1:' + tool + ':' + field
}

export function saveDraft(storage: Pick<Storage, 'setItem' | 'removeItem'>, key: string, value: string): string {
  if (new TextEncoder().encode(value).length > STORAGE_LIMIT) {
    return '內容超過 500 KB，本次不自動暫存。切換工具後仍可回來編輯。'
  }
  try {
    if (value) storage.setItem(key, value)
    else storage.removeItem(key)
    return ''
  } catch {
    return '無法寫入瀏覽器暫存，這次的內容仍可繼續編輯。'
  }
}

export async function readTextFile(file: File): Promise<string> {
  if (file.size > FILE_LIMIT) throw new Error('檔案超過 20 MB。')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
  } catch (error) {
    throw new Error('無法讀取檔案，請使用 UTF-8 編碼。', { cause: error })
  }
}
