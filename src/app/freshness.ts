import type { Router } from 'vue-router'

/**
 * After a new version is deployed, a page that was already open still asks for the old version's
 * code files, which no longer exist: buttons that open a page or dialog then do nothing. When a
 * code file fails to load, the app reloads once, to the same place, to get the new version. A
 * second failure soon after is left alone, so a real outage cannot cause a reload loop.
 */
const KEY = 'app.reloaded_for_version'
const QUIET_MS = 30_000

function recentlyReloaded(): boolean {
  try {
    return Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < QUIET_MS
  } catch {
    return false
  }
}

function reload(to?: string): boolean {
  if (recentlyReloaded()) return false
  try {
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    /* storage unavailable: reload anyway, once */
  }
  if (to) window.location.assign(to)
  else window.location.reload()
  return true
}

/** A failed load of a code file (named differently by each browser). */
export function isStaleCode(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError/i.test(
    message,
  )
}

export function reloadOnNewVersion(router: Router): void {
  // Raised by the build's loader when a code file for a dialog or page cannot be fetched.
  window.addEventListener('vite:preloadError', (event) => {
    if (reload()) event.preventDefault()
  })
  // A page's code that fails while navigating: reload straight into that page.
  router.onError((error, to) => {
    if (isStaleCode(error)) reload(to.fullPath)
  })
}
