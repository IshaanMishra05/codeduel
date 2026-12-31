// Use the same owner, session, problem and language key in both stores.
// An unsaved edit takes precedence over an older copy on disk.
const pending = new Map<string, string>()
const temporary = 'Tab only · copy before reloading'

export function readDraft(key: string) {
  const unsaved = pending.get(key)
  if (unsaved !== undefined) return { value: unsaved, status: temporary }
  try {
    return { value: localStorage.getItem(key), status: 'Local draft' }
  } catch {
    return { value: null, status: temporary }
  }
}

export function saveDraft(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
    pending.delete(key)
    return 'Saved on this device'
  } catch {
    pending.set(key, value)
    return temporary
  }
}
