import type { Question } from '../types'
import type { Exam } from '../lib/exam'

// One JSON array per practice exam: `exams/exam-<n>.json`. Kept out of the practice question pool.
export const EXAM_FILES: Record<string, Question[]> = Object.fromEntries(
  Object.entries(import.meta.glob<Question[]>('./exams/exam-*.json', { eager: true, import: 'default' })).map(
    ([path, questions]) => [path.replace('./exams/', ''), questions],
  ),
)

export const EXAMS: Exam[] = Object.entries(EXAM_FILES)
  .map(([file, questions]) => ({ id: Number(/exam-(\d+)\.json/.exec(file)?.[1]), title: `Practice Exam ${/exam-(\d+)\.json/.exec(file)?.[1]}`, questions }))
  .sort((a, b) => a.id - b.id)
