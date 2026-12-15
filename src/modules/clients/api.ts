import { http } from '@/app/http'
import type { Branch, Client } from '@/types/api'

export type ClientInput = Partial<
  Pick<
    Client,
    | 'first_name'
    | 'last_name'
    | 'first_name_ar'
    | 'last_name_ar'
    | 'mobile'
    | 'email'
    | 'gender'
    | 'birth_date'
    | 'preferred_branch_id'
    | 'preferred_language'
    | 'notes'
    | 'allergies'
    | 'marketing_consent'
    | 'tags'
    | 'is_active'
  >
>

export interface ClientVisit {
  id: string
  code: string
  type: 'invoice' | 'credit_note'
  issued_at: string
  total: string
  branch: { name_en: string; name_ar: string | null } | null
  items: { name_en: string; name_ar: string | null; quantity: string; staff: { name_en: string; name_ar: string | null } | null }[]
}

export interface ClientVisits {
  summary: {
    visits: number
    spent: string
    first: string | null
    last: string | null
    favourites: { name_en: string; name_ar: string | null; times: number }[]
  }
  data: ClientVisit[]
  has_more: boolean
}

export const clientsApi = {
  async visits(id: string, page = 1): Promise<ClientVisits> {
    const { data } = await http.get<ClientVisits>(`/clients/${id}/visits`, { params: { page } })
    return data
  },
  async get(id: string): Promise<Client> {
    const { data } = await http.get<Client>(`/clients/${id}`)
    return data
  },
  async create(input: ClientInput): Promise<Client> {
    const { data } = await http.post<Client>('/clients', input)
    return data
  },
  async update(id: string, input: ClientInput): Promise<Client> {
    const { data } = await http.patch<Client>(`/clients/${id}`, input)
    return data
  },
  async remove(id: string): Promise<void> {
    await http.delete(`/clients/${id}`)
  },
  async branches(): Promise<Branch[]> {
    const { data } = await http.get<{ data: Branch[] }>('/branches')
    return data.data
  },
}
