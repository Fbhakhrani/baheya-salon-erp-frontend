import type { MaintenanceStatus } from '../../api'

/** The badge colour of a maintenance job's status. */
export const maintenanceTone: Record<MaintenanceStatus, 'warning' | 'info' | 'success' | 'danger' | 'neutral'> = {
  reported: 'warning',
  approved: 'info',
  completed: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

/** What can be done to a job from its page. */
export type MaintenanceAction = 'approve' | 'reject' | 'complete' | 'bill'
