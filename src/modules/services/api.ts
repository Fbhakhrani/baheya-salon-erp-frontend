import { http } from '@/app/http'
import type {
  Branch,
  CommissionLine,
  Paginated,
  ServiceCostRow,
  CommissionType,
  Service,
  ServiceCategory,
  ServiceDepartment,
  ServiceGender,
} from '@/types/api'

export interface ServiceInput {
  category_id: string | null
  name_en: string
  name_ar: string | null
  description: string | null
  duration_minutes: number
  price: string
  gender: ServiceGender
  online_booking: boolean
  color: string | null
  is_active: boolean
  commission_type: CommissionType | null
  commission_value: string | null
  /** Branches offering the service; price only when the branch charges differently. */
  branches: { branch_id: string; price: string | null }[]
}

export type CategoryInput = Pick<ServiceCategory, 'name_en' | 'name_ar' | 'sort_order' | 'is_active'> & { department_id?: string | null }

export const servicesApi = {
  async get(id: string): Promise<Service> {
    const { data } = await http.get<Service>(`/services/${id}`)
    return data
  },
  async create(input: ServiceInput): Promise<Service> {
    const { data } = await http.post<Service>('/services', input)
    return data
  },
  async update(id: string, input: Partial<ServiceInput>): Promise<Service> {
    const { data } = await http.patch<Service>(`/services/${id}`, input)
    return data
  },
  async remove(id: string): Promise<void> {
    await http.delete(`/services/${id}`)
  },
  async commissions(id: string): Promise<CommissionLine[]> {
    const { data } = await http.get<{ data: CommissionLine[] }>(`/services/${id}/commissions`)
    return data.data
  },
  /** Standard cost and margin at each branch, optionally for one staff member. */
  async costing(
    id: string,
    staffId?: string | null,
  ): Promise<{ data: ServiceCostRow[]; include_salary: boolean; include_overheads: boolean }> {
    const { data } = await http.get<{ data: ServiceCostRow[]; include_salary: boolean; include_overheads: boolean }>(
      `/services/${id}/costing`,
      {
        params: staffId ? { staff_id: staffId } : {},
      },
    )
    return data
  },
  async categories(): Promise<ServiceCategory[]> {
    const { data } = await http.get<{ data: ServiceCategory[] }>('/service-categories')
    return data.data
  },
  async createCategory(input: CategoryInput): Promise<ServiceCategory> {
    const { data } = await http.post<ServiceCategory>('/service-categories', input)
    return data
  },
  async updateCategory(id: string, input: Partial<CategoryInput>): Promise<ServiceCategory> {
    const { data } = await http.patch<ServiceCategory>(`/service-categories/${id}`, input)
    return data
  },
  async removeCategory(id: string): Promise<void> {
    await http.delete(`/service-categories/${id}`)
  },
  async departments(): Promise<ServiceDepartment[]> {
    const { data } = await http.get<{ data: ServiceDepartment[] }>('/service-departments')
    return data.data
  },
  async createDepartment(input: { name_en: string; name_ar: string | null }): Promise<ServiceDepartment> {
    const { data } = await http.post<{ data: ServiceDepartment }>('/service-departments', input)
    return data.data
  },
  async updateDepartment(id: string, input: Partial<ServiceDepartment>): Promise<ServiceDepartment> {
    const { data } = await http.patch<{ data: ServiceDepartment }>(`/service-departments/${id}`, input)
    return data.data
  },
  async removeDepartment(id: string): Promise<void> {
    await http.delete(`/service-departments/${id}`)
  },
  /** Seats per branch; null removes a branch's limit. */
  async saveSeats(departmentId: string, seats: Record<string, number | null>): Promise<Record<string, number>> {
    const { data } = await http.put<{ data: Record<string, number> }>(`/service-departments/${departmentId}/seats`, { seats })
    return data.data
  },
  async branches(): Promise<Branch[]> {
    const { data } = await http.get<{ data: Branch[] }>('/branches')
    return data.data
  },
  /** Every active service, for pickers (skills), however long the menu is. */
  async all(): Promise<Service[]> {
    const services: Service[] = []
    for (let page = 1; ; page++) {
      const { data } = await http.get<Paginated<Service>>('/services', {
        params: { page, per_page: 100, sort: 'name_en', q: JSON.stringify({ filters: ['active'] }) },
      })
      services.push(...data.data)
      if (page >= data.meta.last_page) return services
    }
  },
}
