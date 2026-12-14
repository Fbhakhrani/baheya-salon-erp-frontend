import { ref } from 'vue'

export interface Toast {
  id: number
  tone: 'success' | 'error' | 'info'
  message: string
}

const toasts = ref<Toast[]>([])
let nextId = 1

/** Small notification messages shown in the corner by ToastHost. */
export function useToast() {
  function show(message: string, tone: Toast['tone'] = 'info', timeout = 4000): void {
    const id = nextId++
    toasts.value.push({ id, tone, message })
    window.setTimeout(() => dismiss(id), timeout)
  }

  function dismiss(id: number): void {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  return {
    toasts,
    dismiss,
    success: (message: string) => show(message, 'success'),
    error: (message: string) => show(message, 'error', 6000),
    info: (message: string) => show(message, 'info'),
  }
}
