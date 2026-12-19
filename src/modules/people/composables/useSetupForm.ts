import { ref } from 'vue'
import { ask } from '@/composables/useAsk'
import { useToast } from '@/composables/useToast'
import { errorMessage, usePeople, validationErrors } from '../util'

/**
 * Saving and removing the records of an HR setup section: a save closes its dialog and loads the
 * section again, or shows what is wrong field by field; a removal asks first.
 */
export function useSetupForm(reload: () => Promise<void>) {
  const { t } = usePeople()
  const toast = useToast()
  const busy = ref(false)
  const errors = ref<Record<string, string>>({})

  async function save(action: () => Promise<unknown>, close: () => void): Promise<void> {
    busy.value = true
    errors.value = {}
    try {
      await action()
      close()
      await reload()
    } catch (error) {
      errors.value = validationErrors(error)
      toast.error(errorMessage(error))
    } finally {
      busy.value = false
    }
  }

  async function remove(action: () => Promise<void>): Promise<void> {
    if (!(await ask.confirm(t('hr.confirm_delete')))) return
    try {
      await action()
      await reload()
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return { busy, errors, save, remove }
}
