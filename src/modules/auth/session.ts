import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { http, setUnauthorizedHandler } from '@/app/http'
import { resetBookingBranch } from '@/modules/bookings/useBookingBranch'
import type { Session } from '@/types/api'

/** The password was right; the authenticator app's code comes next. */
export interface TwoFactorStep {
  two_factor: 'code' | 'setup'
  setup?: { secret: string; uri: string }
}

export function isTwoFactorStep(value: Session | TwoFactorStep): value is TwoFactorStep {
  return 'two_factor' in value
}

/**
 * The signed-in user and the company. Held in memory only: the session itself lives in an
 * httpOnly cookie, and the server is the authority for every permission.
 */
export const useSession = defineStore('session', () => {
  const session = ref<Session | null>(null)
  const loaded = ref(false)

  const user = computed(() => session.value?.user ?? null)
  const company = computed(() => session.value?.company ?? null)
  const isAuthenticated = computed(() => session.value !== null)

  function can(permission: string): boolean {
    return session.value?.permissions.includes(permission) ?? false
  }

  /** Holds any of the permissions (a page open to more than one role). */
  function canAny(permissions: string | string[]): boolean {
    return (Array.isArray(permissions) ? permissions : [permissions]).some(can)
  }

  /** The company's name in the given language. */
  function companyName(locale: string): string {
    const c = company.value
    return c ? (locale === 'ar' && c.name_ar) || c.name_en : ''
  }

  /** Restores an existing cookie session on page load. */
  async function restore(): Promise<void> {
    if (loaded.value) return
    try {
      const { data } = await http.get<Session>('/auth/me')
      session.value = data
    } catch {
      session.value = null
    } finally {
      loaded.value = true
    }
  }

  /** Reads the session again (after permissions or company details change). */
  async function reload(): Promise<void> {
    loaded.value = false
    await restore()
  }

  /**
   * Checks the password. A user on two-step sign-in is not signed in yet: the answer says whether
   * to ask for the code, or to link the authenticator app first.
   */
  async function login(email: string, password: string, remember: boolean): Promise<Session | TwoFactorStep> {
    const response = await http.post<Session | TwoFactorStep>('/auth/login', { email, password, remember })
    if (response.status === 202) return response.data
    session.value = response.data as Session
    return response.data
  }

  /** Finishes a two-step sign-in with the app's code or a recovery code. */
  async function confirmCode(code: string): Promise<Session & { recovery_codes?: string[] }> {
    const { data } = await http.post<Session & { recovery_codes?: string[] }>('/auth/two-factor', { code })
    return data
  }

  /** Signs in with the session the code opened (after the recovery codes are seen). */
  function enter(data: Session): void {
    session.value = data
  }

  async function logout(): Promise<void> {
    try {
      await http.post('/auth/logout')
    } finally {
      session.value = null
      resetBookingBranch()
    }
  }

  setUnauthorizedHandler(() => {
    session.value = null
  })

  return { session, loaded, user, company, isAuthenticated, can, canAny, companyName, reload, restore, login, confirmCode, enter, logout }
})
