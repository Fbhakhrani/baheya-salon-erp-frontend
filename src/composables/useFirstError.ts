import { nextTick } from 'vue'

/**
 * After a form is refused, brings the first field marked invalid into view and puts the cursor in
 * it, so a message at the bottom of a long form is not missed when Save is at the top.
 */
export async function revealFirstError(root: ParentNode = document): Promise<void> {
  await nextTick()
  const field = root.querySelector<HTMLElement>('[aria-invalid="true"]')
  if (!field) return
  field.scrollIntoView({ block: 'center', behavior: 'smooth' })
  field.focus({ preventScroll: true })
}
