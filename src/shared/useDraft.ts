import { onScopeDispose, ref, watch } from 'vue'
import { saveDraft, storageKey } from './storage'

const memory = new Map<string, string>()
const warnings = new Map<string, string>()

export function useDraft(tool: string, field: string, initial = '') {
  const key = storageKey(tool, field)
  let original = memory.get(key)
  try { original ??= localStorage.getItem(key) ?? initial } catch { original ??= initial }
  const value = ref(original)
  const warning = ref(warnings.get(key) ?? '')
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending = false
  function flush() {
    clearTimeout(timer)
    if (!pending) return
    pending = false
    try { warning.value = saveDraft(localStorage, key, value.value) }
    catch { warning.value = '無法存取瀏覽器暫存。' }
    if (warning.value) warnings.set(key, warning.value)
    else warnings.delete(key)
  }
  watch(value, input => {
    memory.set(key, input)
    pending = true
    clearTimeout(timer)
    timer = setTimeout(flush, 180)
  }, { flush: 'sync' })
  window.addEventListener('pagehide', flush)
  onScopeDispose(() => {
    flush()
    window.removeEventListener('pagehide', flush)
  })
  return { value, warning, flush }
}
