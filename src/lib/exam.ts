import { DOMAINS } from '../types'
import type { DomainId, Question } from '../types'
import { isCorrect, shuffle, type Accuracy, type Rng } from './quiz'

/** Real SAA-C03: 65 questions in 130 minutes, scaled score 100-1000, pass at 720. */
export const EXAM_SIZE = 65
export const EXAM_MINUTES = 130
export const PASS_SCORE = 720
export const EXAM_COUNT = 6

/** Questions per domain in one practice exam (30/26/24/20 weights, summing to 65). */
export const EXAM_COMPOSITION: Record<DomainId, number> = { secure: 19, resilient: 17, performant: 16, cost: 13 }

export interface Exam {
  /** 1-based exam number. */
  id: number
  title: string
  questions: Question[]
}

/** Resumable exam in progress. Timer is an absolute end time so refreshes do not reset it. */
export interface ExamState {
  examId: number
  /** Question order for this attempt. */
  qids: string[]
  /** Displayed option order per question id. */
  optionOrder: Record<string, string[]>
  answers: Record<string, string[]>
  flags: string[]
  index: number
  startedAt: number
  /** Epoch ms when time runs out; null when the timer is off. */
  endsAt: number | null
}

export interface ExamScore {
  correct: number
  total: number
  /** Estimated scaled score, 100-1000. */
  scaled: number
  passed: boolean
  byDomain: Record<DomainId, Accuracy>
}

export interface ExamRecord extends ExamScore {
  examId: number
  finishedAt: number
  timed: boolean
}

export function startExam(exam: Exam, timed: boolean, now = Date.now(), rng: Rng = Math.random): ExamState {
  const questions = shuffle(exam.questions, rng)
  return {
    examId: exam.id,
    qids: questions.map((q) => q.id),
    optionOrder: Object.fromEntries(questions.map((q) => [q.id, shuffle(q.options, rng).map((o) => o.id)])),
    answers: {},
    flags: [],
    index: 0,
    startedAt: now,
    endsAt: timed ? now + EXAM_MINUTES * 60_000 : null,
  }
}

/** Resolves a saved state against the exam; null if the exam changed and the state no longer fits. */
export function examQuestions(exam: Exam, state: ExamState): Question[] | null {
  const byId = new Map(exam.questions.map((q) => [q.id, q]))
  const out: Question[] = []
  for (const id of state.qids) {
    const q = byId.get(id)
    const order = state.optionOrder[id]
    if (!q || !order || order.length !== q.options.length) return null
    const opts = new Map(q.options.map((o) => [o.id, o]))
    if (!order.every((oid) => opts.has(oid))) return null
    out.push({ ...q, options: order.map((oid) => opts.get(oid)!) })
  }
  return out
}

/** All-or-nothing per question, unanswered counts as wrong. Scaled score is a linear estimate. */
export function scoreExam(questions: readonly Question[], answers: Record<string, string[]>): ExamScore {
  const byDomain = Object.fromEntries(DOMAINS.map((d) => [d.id, { correct: 0, total: 0 }])) as Record<DomainId, Accuracy>
  let correct = 0
  for (const q of questions) {
    const ok = isCorrect(q, answers[q.id] ?? [])
    byDomain[q.domain].total++
    if (ok) {
      byDomain[q.domain].correct++
      correct++
    }
  }
  const total = questions.length
  const scaled = total === 0 ? 100 : Math.round(100 + (900 * correct) / total)
  return { correct, total, scaled, passed: scaled >= PASS_SCORE, byDomain }
}

export type QuestionStatus = 'answered' | 'flagged' | 'unanswered'

export function isAnswered(q: Question, answers: Record<string, string[]>): boolean {
  return (answers[q.id]?.length ?? 0) === q.correct.length
}

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${h}:${pad(m)}:${pad(s % 60)}`
}

// --- persistence -----------------------------------------------------------

export const EXAM_STATE_KEY = 'aws-saa:exam-inprogress'
export const EXAM_RECORDS_KEY = 'aws-saa:exam-results'

function read(storage: Storage, key: string): unknown {
  try {
    const raw = storage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function loadExamState(storage: Storage = localStorage): ExamState | null {
  const v = read(storage, EXAM_STATE_KEY)
  if (!isObj(v)) return null
  if (
    typeof v.examId !== 'number' ||
    !Array.isArray(v.qids) ||
    !isObj(v.optionOrder) ||
    !isObj(v.answers) ||
    !Array.isArray(v.flags) ||
    typeof v.index !== 'number' ||
    typeof v.startedAt !== 'number' ||
    !(v.endsAt === null || typeof v.endsAt === 'number')
  )
    return null
  return v as unknown as ExamState
}

export function saveExamState(state: ExamState | null, storage: Storage = localStorage): void {
  try {
    if (state) storage.setItem(EXAM_STATE_KEY, JSON.stringify(state))
    else storage.removeItem(EXAM_STATE_KEY)
  } catch {
    // Storage unavailable: the exam still works for this session.
  }
}

export function loadExamRecords(storage: Storage = localStorage): ExamRecord[] {
  const v = read(storage, EXAM_RECORDS_KEY)
  return Array.isArray(v) ? (v.filter((r) => isObj(r) && typeof r.examId === 'number' && typeof r.scaled === 'number') as unknown as ExamRecord[]) : []
}

export function saveExamRecord(record: ExamRecord, storage: Storage = localStorage): ExamRecord[] {
  const all = [...loadExamRecords(storage), record]
  try {
    storage.setItem(EXAM_RECORDS_KEY, JSON.stringify(all))
  } catch {
    // ignore
  }
  return all
}

export const bestScore = (records: readonly ExamRecord[], examId: number): ExamRecord | undefined =>
  records.filter((r) => r.examId === examId).reduce<ExamRecord | undefined>((b, r) => (!b || r.scaled > b.scaled ? r : b), undefined)
