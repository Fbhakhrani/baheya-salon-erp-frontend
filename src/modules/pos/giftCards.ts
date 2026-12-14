import type { GiftCard } from '@/types/api'

export const giftStatusTone: Record<GiftCard['status'], 'success' | 'neutral' | 'warning' | 'danger'> = {
  active: 'success',
  used: 'neutral',
  expired: 'warning',
  void: 'danger',
}
