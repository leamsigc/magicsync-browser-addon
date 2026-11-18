import {reactive} from 'vue'

export interface Toast {
  id: number
  message: string
  kind: 'success' | 'error'
}

export const toasts = reactive<Toast[]>([])
let nextId = 0

function show(message: string, kind: 'success' | 'error'): void {
  const id = nextId++
  toasts.push({id, message, kind})
  setTimeout(() => {
    const index = toasts.findIndex((toast) => toast.id === id)
    if (index !== -1) toasts.splice(index, 1)
  }, 2600)
}

export function useToast() {
  return {
    success: (message: string) => show(message, 'success'),
    error: (message: string) => show(message, 'error'),
  }
}
