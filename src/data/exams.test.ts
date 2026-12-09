import { describe, expect, it } from 'vitest'
import { DOMAINS } from '../types'
import { EXAM_COMPOSITION, EXAM_COUNT, EXAM_SIZE } from '../lib/exam'
import { QUESTIONS } from './questions'
import { EXAMS, EXAM_FILES } from './exams'
import {
  CHOOSE,
  COUNT_WORD,
  DUPLICATE_SIMILARITY,
  KEY_LENGTH_RATIO,
  KEY_LONGEST_RATE,
  KEY_TOP2_RATE,
  MULTI_KEYS_LONGEST_MAX,
  OPTION_COUNT,
  jaccard,
  keyLength,
  keyLengthRank,
  keysAreLongest,
  letters,
  longestDistractor,
  signature,
} from './checks'

const all = EXAMS.flatMap((e) => e.questions)

describe('practice exams', () => {
  it('has well-named, consecutively numbered exam files', () => {
    for (const file of Object.keys(EXAM_FILES)) expect(file).toMatch(/^exam-[1-9]\d*\.json$/)
    expect(EXAMS.map((e) => e.id)).toEqual(Array.from({ length: EXAMS.length }, (_, i) => i + 1))
    expect(EXAMS.length).toBeLessThanOrEqual(EXAM_COUNT)
  })

  it('has unique ids and text across exams and the practice bank', () => {
    const pool = [...QUESTIONS, ...all]
    const ids = pool.map((q) => q.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i), 'duplicate ids').toEqual([])
    const texts = pool.map((q) => q.text.trim().toLowerCase())
    expect(pool.filter((_, i) => texts.indexOf(texts[i]) !== i).map((q) => q.id), 'duplicate text').toEqual([])
  })

  it('has no near-duplicate scenarios against the bank or other exams', () => {
    const bank = QUESTIONS.map(signature)
    const sigs = all.map(signature)
    const pairs: string[] = []
    for (let i = 0; i < all.length; i++) {
      for (let j = 0; j < bank.length; j++)
        if (jaccard(sigs[i], bank[j]) > DUPLICATE_SIMILARITY) pairs.push(`${all[i].id} ~ ${QUESTIONS[j].id}`)
      for (let j = i + 1; j < all.length; j++)
        if (jaccard(sigs[i], sigs[j]) > DUPLICATE_SIMILARITY) pairs.push(`${all[i].id} ~ ${all[j].id}`)
    }
    expect(pairs, 'near-duplicate questions').toEqual([])
  })

  for (const exam of EXAMS) {
    describe(exam.title, () => {
      it(`has ${EXAM_SIZE} questions in the exam domain mix`, () => {
        expect(exam.questions).toHaveLength(EXAM_SIZE)
        for (const d of DOMAINS)
          expect(exam.questions.filter((q) => q.domain === d.id).length, d.id).toBe(EXAM_COMPOSITION[d.id])
      })

      it('has a realistic share of multi-select questions (4-9)', () => {
        const multi = exam.questions.filter((q) => q.correct.length > 1).length
        expect(multi).toBeGreaterThanOrEqual(4)
        expect(multi).toBeLessThanOrEqual(9)
      })

      it.each(exam.questions.map((q) => [q.id, q] as const))('%s is well-formed', (_, q) => {
        expect(q.id).toMatch(new RegExp(`^exam${exam.id}-${q.domain}-\\d{2}$`))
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

      it('spreads single-answer correct letters (no letter above 40%)', () => {
        const singles = exam.questions.filter((q) => q.correct.length === 1)
        const counts = new Map<string, number>()
        for (const q of singles) counts.set(q.correct[0], (counts.get(q.correct[0]) ?? 0) + 1)
        expect(Math.max(...counts.values()) / singles.length).toBeLessThanOrEqual(0.4)
      })

      it('varies multi-select key combinations', () => {
        const combos = exam.questions.filter((q) => q.correct.length > 1).map((q) => [...q.correct].sort().join(''))
        const top = Math.max(...combos.map((c) => combos.filter((x) => x === c).length))
        expect(top, `combos: ${combos.join(' ')}`).toBeLessThanOrEqual(Math.ceil(combos.length / 2))
      })

      it(`has no single-answer key ${KEY_LENGTH_RATIO}x longer than every distractor`, () => {
        const tells = exam.questions
          .filter((q) => q.correct.length === 1 && keyLength(q) >= KEY_LENGTH_RATIO * longestDistractor(q))
          .map((q) => q.id)
        expect(tells).toEqual([])
      })

      it(`has the key as the longest option in at most ${KEY_LONGEST_RATE * 100}% of single-answer questions`, () => {
        const singles = exam.questions.filter((q) => q.correct.length === 1)
        const longest = singles.filter((q) => keyLength(q) >= longestDistractor(q)).map((q) => q.id)
        expect(longest.length / singles.length, `key is longest: ${longest.join(', ')}`).toBeLessThanOrEqual(KEY_LONGEST_RATE)
      })

      it(`has the key among the two longest options in ${KEY_TOP2_RATE.min * 100}-${KEY_TOP2_RATE.max * 100}% of single-answer questions`, () => {
        const singles = exam.questions.filter((q) => q.correct.length === 1)
        const top2 = singles.filter((q) => keyLengthRank(q) <= 2).map((q) => q.id)
        const rate = top2.length / singles.length
        expect(rate, `key in top 2: ${top2.join(', ')}`).toBeLessThanOrEqual(KEY_TOP2_RATE.max)
        expect(rate, `key in top 2: ${top2.join(', ')}`).toBeGreaterThanOrEqual(KEY_TOP2_RATE.min)
      })

      it(`has at most ${MULTI_KEYS_LONGEST_MAX} multi-select questions whose keys are the longest options`, () => {
        const tells = exam.questions.filter((q) => q.correct.length > 1 && keysAreLongest(q)).map((q) => q.id)
        expect(tells.length, tells.join(', ')).toBeLessThanOrEqual(MULTI_KEYS_LONGEST_MAX)
      })
    })
  }
})
