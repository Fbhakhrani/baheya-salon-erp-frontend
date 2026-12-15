import type { Directive } from 'vue'

/**
 * v-tab-bar on a row of tabs: the mouse wheel scrolls the row sideways, and the active tab
 * (aria-current, or data-active) is scrolled into view when the row appears or changes.
 */
function showActive(el: HTMLElement): void {
  const active = el.querySelector<HTMLElement>('[aria-current="page"], [data-active="true"]')
  if (!active || el.scrollWidth <= el.clientWidth) return
  const row = el.getBoundingClientRect()
  const tab = active.getBoundingClientRect()
  if (tab.left < row.left || tab.right > row.right) {
    el.scrollBy({ left: tab.left + tab.width / 2 - (row.left + row.width / 2) })
  }
}

function onWheel(this: HTMLElement, event: WheelEvent): void {
  if (this.scrollWidth <= this.clientWidth || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
  const before = this.scrollLeft
  this.scrollLeft += document.documentElement.dir === 'rtl' ? -event.deltaY : event.deltaY
  if (this.scrollLeft !== before) event.preventDefault()
}

export const vTabBar: Directive<HTMLElement> = {
  mounted(el) {
    el.addEventListener('wheel', onWheel, { passive: false })
    requestAnimationFrame(() => showActive(el))
  },
  updated(el) {
    requestAnimationFrame(() => showActive(el))
  },
  unmounted(el) {
    el.removeEventListener('wheel', onWheel)
  },
}
