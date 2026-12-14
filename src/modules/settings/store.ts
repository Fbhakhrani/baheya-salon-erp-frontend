import { defineStore } from 'pinia'
import { ref } from 'vue'
import { http } from '@/app/http'
import type { BusinessSettings } from '@/types/api'

/** Business settings, loaded once and shared by the screens that show defaults. */
export const useSettings = defineStore('settings', () => {
  const values = ref<BusinessSettings | null>(null)

  async function load(force = false): Promise<BusinessSettings> {
    if (!values.value || force) {
      const { data } = await http.get<{ data: BusinessSettings }>('/settings')
      values.value = data.data
    }
    return values.value
  }

  async function save(input: Partial<BusinessSettings>): Promise<BusinessSettings> {
    const { data } = await http.patch<{ data: BusinessSettings }>('/settings', input)
    values.value = data.data
    return data.data
  }

  return { values, load, save }
})
