import type { ZatcaDevice, ZatcaDocumentStatus } from '@/modules/zatca/types'

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'

export const documentTone: Record<ZatcaDocumentStatus, Tone> = {
  pending: 'info',
  reported: 'success',
  warning: 'warning',
  rejected: 'danger',
  failed: 'danger',
}

/** A branch unit's state for display: not onboarded, onboarding, active or failed. */
export function deviceState(device: ZatcaDevice | null): { key: string; tone: Tone } {
  if (!device) return { key: 'none', tone: 'neutral' }
  if (device.active) return { key: 'active', tone: 'success' }
  if (device.status === 'failed') return { key: 'failed', tone: 'danger' }
  if (device.status === 'active') return { key: 'other_environment', tone: 'warning' }
  return { key: 'onboarding', tone: 'info' }
}
