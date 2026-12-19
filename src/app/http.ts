import axios, { AxiosError } from 'axios'
import { ref } from 'vue'
import { currentLocale } from '@/app/i18n'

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

http.interceptors.request.use(async (config) => {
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
    const method = response.config.method?.toLowerCase() ?? 'get'
    if (!['get', 'head', 'options'].includes(method) && !response.config.url?.startsWith('/chatter')) writes.value++
    return response
  },
  (error: AxiosError) => {
    if (error.response?.status === 401) onUnauthorized()
    if (error.response?.status === 419) csrfReady = null
    return Promise.reject(error)
  },
)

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
