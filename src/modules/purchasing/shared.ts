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
export function formErrors(error: unknown, fallback: string, toastError: (m: string) => void): Record<string, string> {
  const invalid = validationErrors(error)
  if (invalid?.errors) {
    const fields = Object.fromEntries(Object.entries(invalid.errors).map(([k, v]) => [k, v[0] ?? '']))
    toastError(Object.values(fields)[0] ?? fallback)
    return fields
  }
  toastError(errorMessage(error, fallback))
  return {}
}

/** Two decimals as text, for amount inputs. */
export const money2 = (n: number | string) => (Math.round(Number(n || 0) * 100) / 100).toFixed(2)
