import { ref } from 'vue'

/**
 * Questions asked in the app's own dialog instead of the browser's confirm/prompt boxes,
 * so they follow the app's language, direction and look. Each call waits for the answer.
 */
export interface Question {
  message: string
  /** A text box for a note; the answer is its text. */
  input?: boolean
  /** The note must be filled in before OK. */
  required?: boolean
  danger?: boolean
  resolve: (answer: string | boolean | null) => void
}

export const question = ref<Question | null>(null)

function open(q: Omit<Question, 'resolve'>): Promise<string | boolean | null> {
  question.value?.resolve(q.input ? null : false)
  return new Promise((resolve) => {
    question.value = { ...q, resolve }
  })
}

export const ask = {
  /** Yes or no. */
  async confirm(message: string, options: { danger?: boolean } = {}): Promise<boolean> {
    return (await open({ message, danger: options.danger ?? true })) === true
  },
  /** A note, or null when cancelled (the action should then not go ahead). */
  async note(message: string, options: { required?: boolean } = {}): Promise<string | null> {
    const answer = await open({ message, input: true, required: options.required })
    return typeof answer === 'string' ? answer : null
  },
}
