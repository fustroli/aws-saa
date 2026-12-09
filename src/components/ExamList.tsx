import { useState } from 'react'
import { EXAM_COUNT, EXAM_MINUTES, EXAM_SIZE, PASS_SCORE, bestScore, type Exam, type ExamRecord, type ExamState } from '../lib/exam'

interface Props {
  exams: Exam[]
  records: ExamRecord[]
  /** In-progress exam, if any. Only one can be in progress at a time. */
  inProgress: ExamState | null
  onStart: (exam: Exam, timed: boolean) => void
  onResume: () => void
  onBack: () => void
}

export function ExamList({ exams, records, inProgress, onStart, onResume, onBack }: Props) {
  const [timed, setTimed] = useState(true)

  const start = (exam: Exam) => {
    if (inProgress && !confirm('Starting a new exam discards the exam you have in progress. Continue?')) return
    onStart(exam, timed)
  }

  return (
    <section className="card">
      <button className="link back" onClick={onBack}>
        ← Back
      </button>
      <h2>Practice exams</h2>
      <p className="muted">
        {EXAM_SIZE} new questions each, in real exam style: no feedback until you submit, flag questions and revisit
        them. Questions here are not used in Practice mode.
      </p>

      <div className="field">
        <span className="field-label">Timer</span>
        <div className="segmented" role="group">
          <button className={timed ? 'active' : ''} aria-pressed={timed} onClick={() => setTimed(true)}>
            {EXAM_MINUTES} min
          </button>
          <button className={!timed ? 'active' : ''} aria-pressed={!timed} onClick={() => setTimed(false)}>
            Off
          </button>
        </div>
      </div>

      <ul className="exam-list">
        {Array.from({ length: EXAM_COUNT }, (_, i) => i + 1).map((id) => {
          const exam = exams.find((e) => e.id === id)
          const best = bestScore(records, id)
          const active = inProgress?.examId === id
          const answered = active ? Object.keys(inProgress.answers).length : 0
          return (
            <li key={id} className="exam-item">
              <div>
                <strong>Practice Exam {id}</strong>
                <div className="muted small-text">
                  {!exam
                    ? 'Coming soon'
                    : active
                      ? `In progress · ${answered}/${exam.questions.length} answered${inProgress.endsAt === null ? ' · untimed' : ''}`
                      : best
                        ? `Best ${best.scaled}/1000 ${best.scaled >= PASS_SCORE ? '(pass)' : '(below 720)'} · ${records.filter((r) => r.examId === id).length} attempt(s)`
                        : 'Not attempted'}
                </div>
              </div>
              <div className="actions" style={{ marginTop: 0 }}>
                {active && (
                  <button className="primary" onClick={onResume}>
                    Resume
                  </button>
                )}
                <button className={active ? '' : 'primary'} disabled={!exam} onClick={() => exam && start(exam)}>
                  {active ? 'Restart' : best ? 'Retake' : 'Start'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
