import type { AppointmentStatus } from '@/types/api'

/** Badge tones and calendar block styles of each status. */
export const statusTone: Record<AppointmentStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'> = {
  waiting: 'warning',
  booked: 'neutral',
  confirmed: 'info',
  arrived: 'brand',
  in_service: 'warning',
  completed: 'success',
  cancelled: 'danger',
  no_show: 'danger',
}

/** The step buttons, in the order they are offered. */
export const statusActions: AppointmentStatus[] = ['confirmed', 'arrived', 'in_service', 'completed', 'booked', 'no_show', 'cancelled']
