import { http } from '@/app/http'
import type { Deal, Package, Paginated, PosProduct } from '@/types/api'

export type PackageInput = Omit<Package, 'id' | 'code' | 'created_at' | 'items'> & {
  items: { service_id: string | null; product_id: string | null; quantity: number }[]
}
export type DealInput = Omit<Deal, 'id' | 'code' | 'status'>

export const offersApi = {
  async package(id: string): Promise<Package> {
    const { data } = await http.get<Package>(`/packages/${id}`)
    return data
  },
  async savePackage(id: string | null, input: PackageInput): Promise<Package> {
    const { data } = id ? await http.put<Package>(`/packages/${id}`, input) : await http.post<Package>('/packages', input)
    return data
  },
  async removePackage(id: string): Promise<void> {
    await http.delete(`/packages/${id}`)
  },
  async deal(id: string): Promise<Deal> {
    const { data } = await http.get<Deal>(`/deals/${id}`)
    return data
  },
  async saveDeal(id: string | null, input: DealInput): Promise<Deal> {
    const { data } = id ? await http.put<Deal>(`/deals/${id}`, input) : await http.post<Deal>('/deals', input)
    return data
  },
  async removeDeal(id: string): Promise<void> {
    await http.delete(`/deals/${id}`)
  },
  async products(): Promise<Pick<PosProduct, 'id' | 'code' | 'name_en' | 'name_ar'>[]> {
    const { data } = await http.get<Paginated<PosProduct>>('/products', {
      params: { per_page: 200, sort: 'name_en', q: JSON.stringify({ filters: ['active'] }) },
    })
    return data.data
  },
}
