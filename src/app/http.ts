import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { ref } from 'vue'
import { currentLocale, i18n } from '@/app/i18n'
import { ask } from '@/composables/useAsk'

/**
 * The single HTTP client. Authentication uses the Laravel session cookie (Sanctum SPA mode):
 * no token is ever stored in the browser. Axios sends the XSRF-TOKEN cookie back as a header.
 */
export const http = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  withXSRFToken: true,
  headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
})

let csrfReady: Promise<unknown> | null = null

/** Fetches the CSRF cookie once per page load, before the first state-changing request. */
export function ensureCsrfCookie(): Promise<unknown> {
  csrfReady ??= axios.get('/sanctum/csrf-cookie', { withCredentials: true })
  return csrfReady
}

/**
 * How many requests are waiting on the server right now. The top progress bar shows while any
 * is, so a click that has to wait for data visibly does something.
 */
export const pending = ref(0)
function settled(): void {
  pending.value = Math.max(0, pending.value - 1)
}

http.interceptors.request.use(async (config) => {
  pending.value++
  // Server messages come back in the language of the app.
  config.headers.set('Accept-Language', currentLocale())
  if (config.method && !['get', 'head', 'options'].includes(config.method.toLowerCase())) {
    await ensureCsrfCookie()
  }
  return config
})

type UnauthorizedHandler = () => void
let onUnauthorized: UnauthorizedHandler = () => {}

/** Registered by the session store so a 401 anywhere returns the user to the login page. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler): void {
  onUnauthorized = handler
}

/**
 * Counts saved changes (any successful write outside the chatter itself), so a record's
 * history can refresh after the page around it is saved.
 */
export const writes = ref(0)

http.interceptors.response.use(
  (response) => {
    settled()
    const method = response.config.method?.toLowerCase() ?? 'get'
    if (!['get', 'head', 'options'].includes(method) && !response.config.url?.startsWith('/chatter')) writes.value++
    return response
  },
  async (error: AxiosError) => {
    settled()
    if (error.response?.status === 401) onUnauthorized()
    if (error.response?.status === 419) csrfReady = null
    const retried = await overCapacity(error)
    if (retried) return retried
    return Promise.reject(error)
  },
)

/**
 * A booking whose department has no seat left: someone allowed to (a branch manager) is asked
 * for a reason and the same request goes again with it. Works for every booking screen.
 */
async function overCapacity(error: AxiosError) {
  const data = error.response?.data as { errors?: Record<string, string[]> } | undefined
  const config = error.config as (InternalAxiosRequestConfig & { overCapacity?: boolean }) | undefined
  if (error.response?.status !== 422 || !config || config.overCapacity || !data?.errors?.over_capacity || !data.errors.can_override)
    return null
  const reason = await ask.note(`${data.errors.over_capacity[0]} ${i18n.global.t('capacity.override_question')}`, { required: true })
  if (!reason?.trim()) return null
  config.overCapacity = true
  config.headers.set('X-Over-Capacity', encodeURIComponent(reason.trim().slice(0, 255)))
  return http.request(config)
}

export interface ValidationErrors {
  message: string
  errors: Record<string, string[]>
}

/** Returns Laravel's validation errors (HTTP 422) or null for any other error. */
export function validationErrors(error: unknown): ValidationErrors | null {
  if (error instanceof AxiosError && error.response?.status === 422) {
    return error.response.data as ValidationErrors
  }
  return null
}

/** A human-readable message for any API error. */
export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as { message?: string } | undefined
    if (data?.message) return data.message
  }
  return fallback
}
