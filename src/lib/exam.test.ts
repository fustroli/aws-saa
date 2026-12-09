import { describe, expect, it } from 'vitest'
import type { Question } from '../types'
import {
  EXAM_COMPOSITION,
  EXAM_MINUTES,
  EXAM_SIZE,
  bestScore,
  examQuestions,
  formatClock,
  isAnswered,
  loadExamRecords,
  loadExamState,
  saveExamRecord,
  saveExamState,
  scoreExam,
  startExam,
  type Exam,
  type ExamRecord,
} from './exam'

const q = (id: string, correct: string[], domain: Question['domain'] = 'secure'): Question => ({
  id,
  domain,
  text: id,
  options: ['a', 'b', 'c', 'd', 'e'].map((o) => ({ id: o, text: o })),
  correct,
  explanation: '',
})

const exam: Exam = {
  id: 1,
  title: 'Practice Exam 1',
  questions: [q('s1', ['a']), q('s2', ['b', 'c']), q('c1', ['d'], 'cost'), q('r1', ['a'], 'resilient')],
}

class MemStorage implements Storage {
  private m = new Map<string, string>()
  get length() {
    return this.m.size
  }
  clear() {
    this.m.clear()
  }
  getItem(k: string) {
    return this.m.get(k) ?? null
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null
  }
  removeItem(k: string) {
    this.m.delete(k)
  }
  setItem(k: string, v: string) {
    this.m.set(k, v)
  }
}

describe('composition', () => {
  it('sums to the exam size', () => {
    expect(Object.values(EXAM_COMPOSITION).reduce((a, b) => a + b, 0)).toBe(EXAM_SIZE)
  })
})

describe('startExam', () => {
  it('uses every question once and sets the deadline only when timed', () => {
    const timed = startExam(exam, true, 1000)
    expect([...timed.qids].sort()).toEqual(['c1', 'r1', 's1', 's2'])
    expect(timed.endsAt).toBe(1000 + EXAM_MINUTES * 60_000)
    expect(startExam(exam, false, 1000).endsAt).toBeNull()
  })

  it('round-trips through examQuestions with the saved option order', () => {
    const state = startExam(exam, false)
    const qs = examQuestions(exam, state)!
    expect(qs.map((x) => x.id)).toEqual(state.qids)
    for (const x of qs) expect(x.options.map((o) => o.id)).toEqual(state.optionOrder[x.id])
  })

  it('rejects a state that no longer matches the exam', () => {
    const state = startExam(exam, false)
    expect(examQuestions({ ...exam, questions: exam.questions.slice(1) }, state)).toBeNull()
  })
})

describe('scoreExam', () => {
  it('scores all-or-nothing and counts unanswered as wrong', () => {
    const s = scoreExam(exam.questions, { s1: ['a'], s2: ['b'], c1: ['d'] })
    expect(s.correct).toBe(2)
    expect(s.total).toBe(4)
    expect(s.byDomain.secure).toEqual({ correct: 1, total: 2 })
    expect(s.byDomain.cost).toEqual({ correct: 1, total: 1 })
    expect(s.byDomain.resilient).toEqual({ correct: 0, total: 1 })
  })

  it('maps to 100-1000 and passes at 720', () => {
    const qs = Array.from({ length: 10 }, (_, i) => q(`q${i}`, ['a']))
    const answers = (n: number) => Object.fromEntries(qs.slice(0, n).map((x) => [x.id, ['a']]))
    expect(scoreExam(qs, {}).scaled).toBe(100)
    expect(scoreExam(qs, answers(10)).scaled).toBe(1000)
    expect(scoreExam(qs, answers(7)).passed).toBe(true)
    expect(scoreExam(qs, answers(7)).scaled).toBe(730)
    expect(scoreExam(qs, answers(6)).passed).toBe(false)
  })
})

describe('isAnswered', () => {
  it('requires the full number of selections for multi-select', () => {
    expect(isAnswered(exam.questions[1], { s2: ['b'] })).toBe(false)
    expect(isAnswered(exam.questions[1], { s2: ['b', 'c'] })).toBe(true)
  })
})

describe('formatClock', () => {
  it('formats h:mm:ss and clamps at zero', () => {
    expect(formatClock(130 * 60_000)).toBe('2:10:00')
    expect(formatClock(61_000)).toBe('0:01:01')
    expect(formatClock(-5)).toBe('0:00:00')
  })
})

describe('persistence', () => {
  it('saves, loads and clears exam state', () => {
    const storage = new MemStorage()
    const state = startExam(exam, true, 5)
    saveExamState(state, storage)
    expect(loadExamState(storage)).toEqual(state)
    saveExamState(null, storage)
    expect(loadExamState(storage)).toBeNull()
  })

  it('ignores corrupt state', () => {
    const storage = new MemStorage()
    storage.setItem('aws-saa:exam-inprogress', '{"examId":"x"}')
    expect(loadExamState(storage)).toBeNull()
  })

  it('appends records and finds the best score', () => {
    const storage = new MemStorage()
    const rec = (examId: number, scaled: number): ExamRecord => ({
      examId,
      scaled,
      correct: 0,
      total: 0,
      passed: scaled >= 720,
      byDomain: scoreExam([], {}).byDomain,
      finishedAt: 1,
      timed: false,
    })
    saveExamRecord(rec(1, 600), storage)
    saveExamRecord(rec(1, 800), storage)
    saveExamRecord(rec(2, 500), storage)
    const all = loadExamRecords(storage)
    expect(all).toHaveLength(3)
    expect(bestScore(all, 1)?.scaled).toBe(800)
    expect(bestScore(all, 3)).toBeUndefined()
  })
})
