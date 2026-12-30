import { http } from '@/app/http'
import type {
  ExpiringLot,
  LotHistory,
  Paginated,
  ProductLots,
  Product,
  ProductCategory,
  RecipeLine,
  StockDocument,
  StockDocumentType,
  StockMove,
  StockUnit,
  Warehouse,
} from '@/types/api'

export interface ProductInput {
  code: string | null
  barcode: string | null
  category_id: string | null
  name_en: string
  name_ar: string | null
  unit: StockUnit
  purchase_unit_en: string | null
  purchase_unit_ar: string | null
  purchase_factor: string
  kind: 'consumable' | 'custody' | 'asset'
  asset_category_id: string | null
  used_in_services: boolean
  sold_to_clients: boolean
  sale_price: string | null
  reorder_level: string | null
  is_active: boolean
  tracks_lots: boolean
}

export interface StockDocumentInput {
  type: StockDocumentType
  warehouse_id: string
  to_warehouse_id?: string | null
  supplier?: string | null
  reference?: string | null
  document_date: string
  notes?: string | null
  /** In a company warehouse: the branch that pays for what is received or found. */
  owner_branch_id?: string | null
  lines: {
    product_id: string
    quantity: string
    in_purchase_units: boolean
    unit_cost?: string | null
    lot_number?: string | null
    expires_on?: string | null
  }[]
}

export const inventoryApi = {
  async product(id: string): Promise<Product> {
    const { data } = await http.get<Product>(`/products/${id}`)
    return data
  },
  async createProduct(input: ProductInput): Promise<Product> {
    const { data } = await http.post<Product>('/products', input)
    return data
  },
  async updateProduct(id: string, input: Partial<ProductInput>): Promise<Product> {
    const { data } = await http.patch<Product>(`/products/${id}`, input)
    return data
  },
  async removeProduct(id: string): Promise<void> {
    await http.delete(`/products/${id}`)
  },
  /** Products whose name or code contains the term, for pickers. */
  /** Products by name; with a branch, their stock is that branch's. */
  async findProducts(term: string, filters: string[] = ['active'], branchId?: string | null): Promise<Product[]> {
    const fields = term.trim() ? [{ key: 'name', values: [{ label: term.trim() }] }] : []
    const { data } = await http.get<Paginated<Product>>('/products', {
      params: { per_page: 12, sort: 'name_en', q: JSON.stringify({ filters, fields }), ...(branchId ? { branch_id: branchId } : {}) },
    })
    return data.data
  },
  /** A product's stock by lot. */
  async lots(id: string): Promise<ProductLots> {
    const { data } = await http.get<{ data: ProductLots }>(`/products/${id}/lots`)
    return data.data
  },
  /** Everywhere a lot went, latest first. */
  async lot(id: string): Promise<LotHistory> {
    const { data } = await http.get<{ data: LotHistory }>(`/lots/${id}`)
    return data.data
  },
  /** Lots with stock past their expiry date or reaching it within so many days. */
  async expiring(days: number, warehouseId?: string | null): Promise<ExpiringLot[]> {
    const { data } = await http.get<{ data: ExpiringLot[] }>('/lots/expiring', { params: { days, warehouse_id: warehouseId || undefined } })
    return data.data
  },
  async moves(id: string, page = 1): Promise<Paginated<StockMove>> {
    const { data } = await http.get<Paginated<StockMove>>(`/products/${id}/moves`, { params: { page, per_page: 20 } })
    return data
  },
  async categories(): Promise<ProductCategory[]> {
    const { data } = await http.get<{ data: ProductCategory[] }>('/product-categories')
    return data.data
  },
  async createCategory(input: Pick<ProductCategory, 'name_en' | 'name_ar' | 'sort_order'>): Promise<ProductCategory> {
    const { data } = await http.post<ProductCategory>('/product-categories', input)
    return data
  },
  async updateCategory(id: string, input: Partial<ProductCategory>): Promise<ProductCategory> {
    const { data } = await http.patch<ProductCategory>(`/product-categories/${id}`, input)
    return data
  },
  async removeCategory(id: string): Promise<void> {
    await http.delete(`/product-categories/${id}`)
  },
  async warehouses(): Promise<Warehouse[]> {
    const { data } = await http.get<{ data: Warehouse[] }>('/warehouses')
    return data.data
  },
  async createWarehouse(input: Pick<Warehouse, 'code' | 'name_en' | 'name_ar'>): Promise<Warehouse> {
    const { data } = await http.post<Warehouse>('/warehouses', input)
    return data
  },
  async updateWarehouse(id: string, input: Partial<Pick<Warehouse, 'name_en' | 'name_ar' | 'is_active'>>): Promise<Warehouse> {
    const { data } = await http.patch<Warehouse>(`/warehouses/${id}`, input)
    return data
  },
  async document(id: string): Promise<StockDocument> {
    const { data } = await http.get<StockDocument>(`/stock-documents/${id}`)
    return data
  },
  async postDocument(input: StockDocumentInput): Promise<StockDocument> {
    const { data } = await http.post<StockDocument>('/stock-documents', input)
    return data
  },
  async recipe(serviceId: string): Promise<{ data: RecipeLine[]; total_cost: string | null }> {
    const { data } = await http.get<{ data: RecipeLine[]; total_cost: string | null }>(`/services/${serviceId}/recipe`)
    return data
  },
  async saveRecipe(
    serviceId: string,
    lines: { product_id: string; quantity: string }[],
  ): Promise<{ data: RecipeLine[]; total_cost: string | null }> {
    const { data } = await http.put<{ data: RecipeLine[]; total_cost: string | null }>(`/services/${serviceId}/recipe`, { lines })
    return data
  },
}
