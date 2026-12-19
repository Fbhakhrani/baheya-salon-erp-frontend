import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * A "more" menu opened from a button in a table row: fixed on the page beside its button (so the
 * table cannot cut it off), upwards when there is no room below, and closed on scroll or resize.
 */
export function useFloatingMenu(width = 232) {
  /** The row whose menu is open. */
  const openId = ref<string | null>(null)
  const style = ref<Record<string, string>>({})

  function toggle(id: string, event: MouseEvent): void {
    if (openId.value === id) {
      openId.value = null
      return
    }
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const rtl = document.documentElement.dir === 'rtl'
    const left = Math.min(Math.max(8, rtl ? rect.left : rect.right - width), window.innerWidth - width - 8)
    const below = window.innerHeight - rect.bottom
    style.value =
      below < 300 && rect.top > below
        ? { left: `${left}px`, bottom: `${window.innerHeight - rect.top + 4}px`, width: `${width}px` }
        : { left: `${left}px`, top: `${rect.bottom + 4}px`, width: `${width}px` }
    openId.value = id
  }
  const close = () => (openId.value = null)

  onMounted(() => {
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('scroll', close, true)
    window.removeEventListener('resize', close)
  })

  return { openId, style, toggle, close }
}
