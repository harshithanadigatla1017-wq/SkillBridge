export type ToastKind = 'success' | 'error' | 'info'

export type ToastItem = {
  id: number
  kind: ToastKind
  text: string
}

export type ToastListener = (toast: ToastItem) => void

export const toastListeners = new Set<ToastListener>()
let nextId = 1

function guessKind(text: string): ToastKind {
  const lower = text.toLowerCase()
  if (
    lower.includes('success') ||
    lower.includes('submitted') ||
    lower.includes('updated') ||
    lower.includes('deleted') ||
    lower.includes('accepted') ||
    lower.includes('closed') ||
    lower.includes('reopened')
  ) {
    return 'success'
  }
  if (
    lower.includes('please') ||
    lower.includes('wrong') ||
    lower.includes('could not') ||
    lower.includes('failed') ||
    lower.includes('error') ||
    lower.includes('rejected') ||
    lower.includes('invalid')
  ) {
    return 'error'
  }
  return 'info'
}

// Drop-in replacement for window.alert(): shows a non-blocking toast.
export function notify(text: string, kind?: ToastKind) {
  const toast: ToastItem = { id: nextId++, kind: kind ?? guessKind(text), text }
  toastListeners.forEach((listener) => listener(toast))
}
