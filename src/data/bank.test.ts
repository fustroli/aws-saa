import { describe, expect, it } from 'vitest'
import { DOMAINS } from '../types'
import { BANK_FILES, QUESTIONS } from './questions'
import {
  CHOOSE,
  COUNT_WORD,
  DUPLICATE_SIMILARITY,
  KEY_LENGTH_RATIO,
  KEY_LONGEST_RATE,
  OPTION_COUNT,
  jaccard,
  keyLength,
  letters,
  longestDistractor,
  signature,
} from './checks'

const FILE_NAME = /^(secure|resilient|performant|cost)-(\d\.\d)\.json$/

describe('question bank', () => {
  it('has a valid file name for every bank file', () => {
    for (const file of Object.keys(BANK_FILES)) expect(file).toMatch(FILE_NAME)
  })

  it('has unique ids and unique question text', () => {
    const ids = QUESTIONS.map((q) => q.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i), 'duplicate ids').toEqual([])
    const texts = QUESTIONS.map((q) => q.text.trim().toLowerCase())
    expect(QUESTIONS.filter((_, i) => texts.indexOf(texts[i]) !== i).map((q) => q.id), 'duplicate text').toEqual([])
  })

  it('has no near-duplicate scenarios (stem + key)', () => {
    const sigs = QUESTIONS.map(signature)
    const pairs: string[] = []
    for (let i = 0; i < QUESTIONS.length; i++)
      for (let j = i + 1; j < QUESTIONS.length; j++) {
        const sim = jaccard(sigs[i], sigs[j])
        if (sim > DUPLICATE_SIMILARITY) pairs.push(`${QUESTIONS[i].id} ~ ${QUESTIONS[j].id} (${sim.toFixed(2)})`)
      }
    expect(pairs, 'near-duplicate questions').toEqual([])
  })

  for (const [file, questions] of Object.entries(BANK_FILES)) {
    const [, domain, task] = FILE_NAME.exec(file) ?? []

    describe(file, () => {
      it.each(questions.map((q) => [q.id, q] as const))('%s is well-formed', (_, q) => {
        expect(q.id).toMatch(new RegExp(`^${domain}-${task.replace('.', '\\.')}-\\d{2,3}$`))
        expect(q.domain).toBe(domain)
        expect(DOMAINS.map((d) => d.id)).toContain(q.domain)
        expect(q.services?.length, 'services').toBeGreaterThan(0)
        expect(q.explanation.trim(), 'explanation').not.toBe('')

        const answers = q.correct.length
        expect(OPTION_COUNT[answers], 'correct must have 1-3 answers').toBeDefined()
        expect(q.options.map((o) => o.id)).toEqual(letters(OPTION_COUNT[answers]))
        expect(new Set(q.correct).size).toBe(answers)
        for (const c of q.correct) expect(q.options.map((o) => o.id)).toContain(c)
        for (const o of q.options) expect(o.note?.trim(), `note on option ${o.id}`).toBeTruthy()

        const choose = CHOOSE.exec(q.text)
        if (answers === 1) expect(choose, 'single-answer text must not say Choose').toBeNull()
        else expect(choose?.[1]).toBe(COUNT_WORD[answers])
      })

      it('spreads single-answer correct letters (no letter above 50%)', () => {
        const singles = questions.filter((q) => q.correct.length === 1)
        if (singles.length < 8) return
        const counts = new Map<string, number>()
        for (const q of singles) counts.set(q.correct[0], (counts.get(q.correct[0]) ?? 0) + 1)
        expect(Math.max(...counts.values()) / singles.length).toBeLessThanOrEqual(0.5)
      })

      it(`has no single-answer key ${KEY_LENGTH_RATIO}x longer than every distractor`, () => {
        const tells = questions
          .filter((q) => q.correct.length === 1 && keyLength(q) >= KEY_LENGTH_RATIO * longestDistractor(q))
          .map((q) => q.id)
        expect(tells).toEqual([])
      })

      it(`has the key as the longest option in at most ${KEY_LONGEST_RATE * 100}% of single-answer questions`, () => {
        const singles = questions.filter((q) => q.correct.length === 1)
        if (singles.length < 8) return
        const longest = singles.filter((q) => keyLength(q) >= longestDistractor(q)).map((q) => q.id)
        expect(longest.length / singles.length, `key is longest: ${longest.join(', ')}`).toBeLessThanOrEqual(KEY_LONGEST_RATE)
      })
    })
  }
})
