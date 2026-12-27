import { computed, ref } from 'vue'
import { errorMessage, validationErrors } from '@/app/http'
import { purchasingApi, type OrderStatus, type RequestStatus, type SupplierOption } from './api'

/** Badge tones for order and request states. */
export const orderTone: Record<OrderStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'> = {
  draft: 'neutral',
  approved: 'info',
  partial: 'warning',
  received: 'success',
  closed: 'neutral',
  cancelled: 'danger',
}
export const requestTone: Record<RequestStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'> = {
  pending: 'warning',
  approved: 'info',
  rejected: 'danger',
  paid: 'success',
  cancelled: 'neutral',
}

/** Active suppliers, loaded once per page. */
export function useSuppliers() {
  const suppliers = ref<SupplierOption[]>([])
  const load = async () => {
    suppliers.value = await purchasingApi.suppliers().catch(() => [])
  }
  const byId = computed(() => new Map(suppliers.value.map((s) => [s.id, s])))
  return { suppliers, load, byId }
}

/** Field => first message for a 422, or null after showing any other error as a toast. */
/**
 * A refused save's messages by field, the first also as a toast. `rows` maps the lines sent to
 * the rows on the page, for a form that sends only some of its rows (those with a quantity).
 */
export function formErrors(error: unknown, fallback: string, toastError: (m: string) => void, rows?: number[]): Record<string, string> {
  const invalid = validationErrors(error)
  if (invalid?.errors) {
    const onPage = (key: string) => (rows ? key.replace(/^lines\.(\d+)\./, (_, n: string) => `lines.${rows[Number(n)] ?? n}.`) : key)
    const fields = Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [onPage(k), v[0] ?? '']))
    toastError(Object.values(fields)[0] ?? fallback)
    // A line's message also shows above the lines, beside the box marked in red.
    const line = Object.entries(fields).find(([k]) => k.startsWith('lines.'))
    if (line && !fields.lines) fields.lines = line[1]
    return fields
  }
  toastError(errorMessage(error, fallback))
  return {}
}

/** A purchase line whose unit can be packs or pieces. */
export interface UnitLine {
  product: { purchase_factor: string | number | null }
  quantity: string
  unitCost: string
  inPacks: boolean
  /** What the line held before its last unit switch, to go back to exactly. */
  unitSwitch?: { inPacks: boolean; quantity: string; unitCost: string; to: { quantity: string; unitCost: string } }
}

/**
 * After a line's unit changed (v-model has already set inPacks): quantity and price follow, so the
 * line's total stays the same. Switching straight back, with nothing typed in between, restores
 * the figures as they were rather than converting the rounded ones again (5 pcs → 0.417 box →
 * 5.004 pcs).
 */
export function unitSwitched(line: UnitLine): void {
  const factor = Number(line.product.purchase_factor) || 1
  const last = line.unitSwitch
  if (last && last.inPacks === line.inPacks && last.to.quantity === line.quantity && last.to.unitCost === line.unitCost) {
    line.quantity = last.quantity
    line.unitCost = last.unitCost
    line.unitSwitch = undefined
    return
  }
  const before = { inPacks: !line.inPacks, quantity: line.quantity, unitCost: line.unitCost }
  const [q, c] = line.inPacks ? [1 / factor, factor] : [factor, 1 / factor]
  line.quantity = String(Number((Number(line.quantity) * q).toFixed(3)))
  line.unitCost = String(Number((Number(line.unitCost) * c).toFixed(4)))
  line.unitSwitch = { ...before, to: { quantity: line.quantity, unitCost: line.unitCost } }
}
