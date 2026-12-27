/** Receipt lines of products that track lots: one product may come in as several lines, one per lot. */

let counter = 0

/** A key for a line that stays the same while lines are added, split or removed. */
export function lineKey(): string {
  counter += 1
  return `line-${counter}`
}

/**
 * Adds a line for the same product just below, in another lot: nothing typed yet, so the
 * person enters how many came in that lot and its number and expiry.
 */
export function splitLine<T extends { key: string; quantity: string; lotNumber: string; expiresOn: string }>(
  lines: T[],
  index: number,
): void {
  const line = lines[index]
  if (!line) return
  lines.splice(index + 1, 0, { ...line, key: lineKey(), quantity: '', lotNumber: '', expiresOn: '' })
}

/** The lot fields sent for a line: only for a product that tracks lots. */
export function lotInput(tracksLots: boolean | undefined, line: { lotNumber: string; expiresOn: string }) {
  return tracksLots ? { lot_number: line.lotNumber.trim() || null, expires_on: line.expiresOn || null } : {}
}
