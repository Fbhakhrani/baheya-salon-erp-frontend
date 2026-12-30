// The inventory records the API sends.

export type StockUnit = 'g' | 'ml' | 'piece'

export interface ProductCategory {
  id: string
  name_en: string
  name_ar: string | null
  sort_order: number
  products_count?: number
}

export interface WarehouseRef {
  id: string
  code: string
  name_en: string
  name_ar: string | null
}

export interface Warehouse extends WarehouseRef {
  branch_id: string | null
  is_active: boolean
  is_central: boolean
  /** Branch-scoped users can only use their branches' warehouses. */
  can_use: boolean
}

export interface Product {
  id: string
  code: string
  barcode: string | null
  category_id: string | null
  category?: { id: string; name_en: string; name_ar: string | null } | null
  name_en: string
  name_ar: string | null
  unit: StockUnit
  purchase_unit_en: string | null
  purchase_unit_ar: string | null
  purchase_factor: string
  /** consumable: used up when issued; custody: held by an employee until returned. */
  kind: 'consumable' | 'custody' | 'asset'
  asset_category_id: string | null
  used_in_services: boolean
  sold_to_clients: boolean
  sale_price: string | null
  reorder_level: string | null
  is_active: boolean
  /** Lot number and expiry typed on each receipt; stock used earliest expiry first, never once expired. */
  tracks_lots: boolean
  on_hand: string | null
  /** On hand less lots past their expiry date. */
  usable?: string | null
  low_stock: boolean
  /** Only for people who see costs. */
  average_cost?: string
  stock_value?: string
  stock?: { warehouse: WarehouseRef; quantity: string }[]
}

export type StockDocumentType = 'receipt' | 'adjustment' | 'transfer' | 'return'

export interface StockDocument {
  id: string
  code: string
  type: StockDocumentType
  warehouse?: WarehouseRef
  to_warehouse?: WarehouseRef | null
  supplier: string | null
  supplier_id?: string | null
  vat_rate?: string | null
  currency?: string
  exchange_rate?: string
  reference: string | null
  document_date: string
  notes: string | null
  user?: string | null
  lines_count?: number
  /** Purchasing documents tied to it (for people who see purchasing). */
  links?: {
    order: { id: string; code: string } | null
    return_of: { id: string; code: string } | null
    returns: { id: string; code: string }[]
    bill: { id: string; code: string; kind: 'bill' | 'debit_note'; total: string; paid: string; currency?: string } | null
    landed_costs: { id: string; code: string; amount: string; currency?: string }[]
  }
  lines?: {
    product: Pick<Product, 'id' | 'code' | 'name_en' | 'name_ar' | 'unit' | 'purchase_unit_en' | 'purchase_unit_ar'>
    quantity: string
    in_purchase_units: boolean
    stock_quantity: string
    unit_cost: string | null
    /** As typed on a receipt, for a product that tracks lots. */
    lot_number?: string | null
    expires_on?: string | null
  }[]
  created_at: string
}

/** How close a lot is to its expiry date. */
export type LotStatus = 'expired' | 'expiring' | 'good'

export interface LotRef {
  id: string
  number: string
  expires_on: string
  days_left: number
  status: LotStatus
}

/** A product's stock by lot, and what each warehouse holds in no lot (from before it tracked lots). */
export interface ProductLots {
  tracks_lots: boolean
  lots: (LotRef & { quantity: string; warehouses: (WarehouseRef & { id: string; quantity: string })[] })[]
  no_lot: (WarehouseRef & { id: string; quantity: string })[]
}

/** What a stock move was, in the words people use. */
export type MoveEvent =
  | 'receipt'
  | 'adjustment'
  | 'transfer_in'
  | 'transfer_out'
  | 'supplier_return'
  | 'revaluation'
  | 'sale'
  | 'refund'
  | 'service_use'
  | 'issue'
  | 'internal_use'
  | 'issue_cancelled'
  | 'custody_return'

/** What a stock move was and what to open for it: a stock operation, an invoice or an issue. */
export interface MoveSource {
  event: MoveEvent
  reference: string | null
  /** The receipt, count, transfer or return it came from. */
  document_id: string | null
  /** The invoice or refund note, for sales, refunds and services. */
  invoice_id: string | null
  /** The materials issue, for service materials and internal use. */
  issue_id: string | null
}

/** One move of a lot. */
export interface LotMove extends MoveSource {
  id: string
  at: string
  quantity: string
  warehouse: WarehouseRef
  user: string | null
}

export interface LotHistory {
  lot: LotRef & { product: Pick<Product, 'id' | 'code' | 'name_en' | 'name_ar' | 'unit'> }
  moves: LotMove[]
}

/** A lot past or near its expiry date in one warehouse. */
export interface ExpiringLot extends LotRef {
  product: Pick<Product, 'id' | 'code' | 'name_en' | 'name_ar' | 'unit'>
  warehouse: WarehouseRef & { id: string }
  quantity: string
  /** Only for people who see costs. */
  value: string | null
}

export interface StockMove extends MoveSource {
  id: string
  kind: 'receipt' | 'adjustment' | 'transfer_in' | 'transfer_out' | 'consumption' | 'sale' | 'supplier_return' | 'revaluation'
  quantity: string
  balance_after: string
  unit_cost?: string
  value?: string
  warehouse?: { id: string; name_en: string; name_ar: string | null }
  user?: string | null
  created_at: string
}

export interface RecipeLine {
  product: Pick<Product, 'id' | 'code' | 'name_en' | 'name_ar' | 'unit'>
  quantity: string
  cost: string | null
}
