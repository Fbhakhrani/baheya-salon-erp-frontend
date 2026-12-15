import { computed, ref, watch, type Ref } from 'vue'

/**
 * The error to show on a field. Errors come back from the server when a form is saved, and the
 * form only clears them on the next save; once the person changes the field, its error is
 * hidden so the field stops looking wrong. A new error from the next save shows again.
 */
export function useFieldError(error: () => string | undefined, model: Ref<unknown>) {
  const edited = ref(false)

  watch(error, () => (edited.value = false))
  watch(model, () => {
    if (error()) edited.value = true
  })

  return computed(() => (edited.value ? undefined : error()))
}
