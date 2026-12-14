import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSession } from '@/modules/auth/session'
import type { Session } from '@/types/api'

const frontDesk: Session = {
  user: { id: 'u1', name: 'Reem', email: 'frontdesk@baheya.sa', phone: null, locale: 'ar', is_owner: false },
  company: { name_en: 'Baheya', name_ar: 'بهية', currency: 'SAR', timezone: 'Asia/Riyadh' },
  permissions: ['clients.view', 'clients.create'],
  branch_ids: ['b1'],
}

describe('session store', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('answers permission checks from the server-provided list', () => {
    const session = useSession()
    expect(session.can('clients.view')).toBe(false)
    session.session = frontDesk
    expect(session.can('clients.view')).toBe(true)
    expect(session.can('clients.delete')).toBe(false)
  })

  it('names the company in the reader’s language', () => {
    const session = useSession()
    expect(session.companyName('en')).toBe('')
    session.session = frontDesk
    expect(session.companyName('en')).toBe('Baheya')
    expect(session.companyName('ar')).toBe('بهية')
  })
})
