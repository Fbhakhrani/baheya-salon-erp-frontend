import type { Directive } from 'vue'

/**
 * v-tab-bar on a row of tabs: the mouse wheel scrolls the row sideways, the active tab
 * (aria-current, or data-active) is scrolled into view when the row appears or changes, and
 * data-more="start|end|both" tells the stylesheet which edge to fade when tabs are hidden there.
 */
const observers = new WeakMap<HTMLElement, ResizeObserver>()

function markEdges(el: HTMLElement): void {
  const hidden = el.scrollWidth - el.clientWidth
  if (hidden <= 1) {
    el.removeAttribute('data-more')
    return
  }
  // In Arabic scrollLeft runs from 0 down to -hidden; the distance from the start is its size.
  const fromStart = Math.abs(el.scrollLeft)
  const start = fromStart > 1
  const end = fromStart < hidden - 1
  el.setAttribute('data-more', start && end ? 'both' : start ? 'start' : 'end')
}

function onScroll(this: HTMLElement): void {
  markEdges(this)
}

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
    el.addEventListener('scroll', onScroll, { passive: true })
    const observer = new ResizeObserver(() => markEdges(el))
    observer.observe(el)
    observers.set(el, observer)
    requestAnimationFrame(() => {
      showActive(el)
      markEdges(el)
    })
  },
  updated(el) {
    requestAnimationFrame(() => {
      showActive(el)
      markEdges(el)
    })
  },
  unmounted(el) {
    el.removeEventListener('wheel', onWheel)
    el.removeEventListener('scroll', onScroll)
    observers.get(el)?.disconnect()
    observers.delete(el)
  },
}
