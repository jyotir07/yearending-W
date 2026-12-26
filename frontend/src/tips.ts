import type { Category } from './types.ts'

// Shown after any scene, so no example here may repeat a fact from one.
export const TIP: Record<Category, string> = {
  number: 'Say each number together with what it counts, then say the number once more.',
  negation: 'Say the “not” or “don’t” loudly, then say that part again at the end.',
  timing: 'Say when straight after you say what, before you move on.',
  condition: 'Say the “if” or “before” first. Pause. Then say what goes with it.',
  sensitive: 'Say it plainly, even if it feels awkward. Leaving it out feels kind, but nobody can help with what they never hear.',
  detail: 'Count what you hear on your fingers, then say one thing for each finger.',
}
