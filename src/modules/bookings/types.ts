import type { Appointment } from '@/types/api'

/** A client chosen in the booking form. */
export type PickedClient = NonNullable<Appointment['client']>

/** A client added from the booking form by name and mobile. */
export interface NewClient {
  first_name: string
  last_name: string
  mobile: string
}
