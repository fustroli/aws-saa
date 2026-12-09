import type { Question } from '../types'

export const CHOOSE = /\(Choose (TWO|THREE)\.\)/
export const COUNT_WORD: Record<number, string> = { 2: 'TWO', 3: 'THREE' }
// Real exam shape: single answer has 4 options; Choose TWO has 5; Choose THREE has 6.
export const OPTION_COUNT: Record<number, number> = { 1: 4, 2: 5, 3: 6 }
export const letters = (n: number) => 'abcdefghij'.slice(0, n).split('')

// Length tells: a key much longer than every distractor gives the answer away.
export const KEY_LENGTH_RATIO = 1.3
// Chance that the key is the longest of 4 options is 25%; allow some slack.
export const KEY_LONGEST_RATE = 0.4
// Chance that the key is one of the two longest of 4 options is 50%. The upper bound catches keys parked in second place
// to dodge the check above; the lower bound catches overcorrection, where "pick a short option" becomes the tell.
export const KEY_TOP2_RATE = { min: 0.4, max: 0.6 }
// Multi-select questions whose keys are exactly the N longest options (chance is 10% for 2 of 5).
export const MULTI_KEYS_LONGEST_MAX = 2
// Jaccard similarity of stem + key words above which two questions test the same scenario.
// Measured on the bank: true duplicates scored 0.48-0.75, the next-closest distinct pair 0.39.
export const DUPLICATE_SIMILARITY = 0.45

const STOP_WORDS = new Set(
  'a an the and or of to in for on with by is are that this it be as at from which will solution company requirements meet must needs wants'.split(' '),
)
const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w)),
  )
export const jaccard = (a: Set<string>, b: Set<string>) => {
  let shared = 0
  for (const w of a) if (b.has(w)) shared++
  return shared / (a.size + b.size - shared)
}
export const keyLength = (q: Question) => q.options.find((o) => o.id === q.correct[0])!.text.length
/** 1-based length rank of the single-answer key; ties count in the key's favor. */
export const keyLengthRank = (q: Question) => 1 + q.options.filter((o) => o.id !== q.correct[0] && o.text.length > keyLength(q)).length
/** True when the keyed options of a multi-select question are exactly its N longest options. */
export const keysAreLongest = (q: Question) => {
  const shortestKey = Math.min(...q.options.filter((o) => q.correct.includes(o.id)).map((o) => o.text.length))
  return q.options.every((o) => q.correct.includes(o.id) || o.text.length < shortestKey)
}
export const longestDistractor = (q: Question) => Math.max(...q.options.filter((o) => o.id !== q.correct[0]).map((o) => o.text.length))

/** Word set of stem + keyed answers, used to detect near-duplicate scenarios. */
export const signature = (q: Question) =>
  words(q.text + ' ' + q.options.filter((o) => q.correct.includes(o.id)).map((o) => o.text).join(' '))
