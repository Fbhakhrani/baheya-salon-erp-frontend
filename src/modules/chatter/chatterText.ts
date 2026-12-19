import type { ChatterItem } from './api'

/** A calendar day as a key, to tell whether two moments fall on the same day. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

/** Up to two initials of a name, skipping words that do not start with a letter. */
export function initials(name: string | null | undefined): string {
  return (name ?? '?')
    .split(/\s+/)
    .filter((p) => /^\p{L}/u.test(p))
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

/** The note split around its mentions, so they can be shown highlighted. */
export function segments(item: Pick<ChatterItem, 'body' | 'mentions'>): { text: string; mention: boolean }[] {
  const body = item.body ?? ''
  const names = (item.mentions ?? []).map((m) => `@${m.name}`).filter((n) => body.includes(n))
  if (names.length === 0) return [{ text: body, mention: false }]
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return body
    .split(new RegExp(`(${escaped.join('|')})`))
    .filter((s) => s !== '')
    .map((s) => ({ text: s, mention: names.includes(s) }))
}

/** Whole days from today until a due date (negative when overdue). */
export function daysUntil(dueOn: string, today = new Date()): number {
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  return Math.round((new Date(dueOn).getTime() - new Date(todayKey).getTime()) / 86_400_000)
}
