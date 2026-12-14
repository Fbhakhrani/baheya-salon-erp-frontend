import { computed, ref } from 'vue'
import { bookingsApi } from '@/modules/bookings/api'
import type { Branch } from '@/types/api'

const STORAGE_KEY = 'bookings.branch'
const branches = ref<Branch[]>([])
const branchId = ref<string | null>(null)
let loading: Promise<void> | null = null

function remembered(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/** The branch the front desk is working at, shared by the calendar, queue and forms and remembered. */
export function useBookingBranch() {
  async function load(): Promise<void> {
    loading ??= bookingsApi.branches().then((list) => {
      branches.value = list
      const saved = remembered()
      branchId.value = list.find((b) => b.id === saved)?.id ?? list[0]?.id ?? null
    })
    await loading
  }

  function choose(id: string): void {
    branchId.value = id
    try {
      localStorage.setItem(STORAGE_KEY, id)
    } catch {
      /* storage unavailable: the choice lasts for this page only */
    }
  }

  const branch = computed(() => branches.value.find((b) => b.id === branchId.value) ?? null)

  return { branches, branchId, branch, load, choose }
}

/** Forgets the cached branch list (after signing out or switching accounts). */
export function resetBookingBranch(): void {
  branches.value = []
  branchId.value = null
  loading = null
}
