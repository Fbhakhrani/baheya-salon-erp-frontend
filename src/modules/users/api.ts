import { http } from '@/app/http'
import type { Paginated } from '@/types/api'

export interface RoleAssignment {
  role_id: string
  role_name_en?: string | null
  role_name_ar?: string | null
  /** Null: every branch. */
  branch_id: string | null
  branch_name_en?: string | null
  branch_name_ar?: string | null
}

export interface AppUser {
  id: string
  name: string
  email: string
  phone: string | null
  locale: 'ar' | 'en'
  is_owner: boolean
  is_active: boolean
  last_login_at: string | null
  /** The owner requires a code from Google Authenticator at sign-in. */
  two_factor_required: boolean
  /** The user has linked the app (at their first sign-in after it was required). */
  two_factor_linked: boolean
  /** The most, in SAR, this user may approve; null: no limit. */
  approval_limit: string | null
  two_factor_recovery_left: number | null
  roles: RoleAssignment[]
}

export interface AppRole {
  id: string
  key: string
  name_en: string
  name_ar: string
  is_system: boolean
  permissions: string[]
  users_count?: number
}

export type UserInput = {
  name: string
  email: string
  phone: string | null
  locale: 'ar' | 'en'
  password?: string
  is_active?: boolean
  two_factor_required?: boolean
  roles: { role_id: string; branch_id: string | null }[]
}

export const usersApi = {
  async list(params: { search?: string; sort?: string; page?: number; per_page?: number }): Promise<Paginated<AppUser>> {
    const { data } = await http.get<Paginated<AppUser>>('/users', { params })
    return data
  },
  async get(id: string): Promise<AppUser> {
    const { data } = await http.get<AppUser>(`/users/${id}`)
    return data
  },
  async save(id: string | null, input: Partial<UserInput>): Promise<AppUser> {
    const { data } = id ? await http.patch<AppUser>(`/users/${id}`, input) : await http.post<AppUser>('/users', input)
    return data
  },
  /** Forgets a user's linked authenticator app (a lost phone). Owner only. */
  async resetTwoFactor(id: string): Promise<AppUser> {
    const { data } = await http.post<AppUser>(`/users/${id}/two-factor/reset`)
    return data
  },
  async roles(): Promise<AppRole[]> {
    const { data } = await http.get<{ data: AppRole[] }>('/roles')
    return data.data
  },
  /** The permission catalogue by module: key => description. */
  async permissions(): Promise<Record<string, Record<string, string>>> {
    const { data } = await http.get<{ data: Record<string, Record<string, string>> }>('/permissions')
    return data.data
  },
  async saveRole(id: string | null, input: { name_en: string; name_ar: string; permissions: string[] }): Promise<AppRole> {
    const { data } = id ? await http.put<AppRole>(`/roles/${id}`, input) : await http.post<AppRole>('/roles', input)
    return data
  },
  async removeRole(id: string): Promise<void> {
    await http.delete(`/roles/${id}`)
  },
}
