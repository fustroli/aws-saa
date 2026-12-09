import { useEffect, useRef, useState } from 'react'
import { DOMAINS } from '../types'
import type { Question } from '../types'
import { isMultiSelect } from '../lib/quiz'
import { formatClock, isAnswered, type ExamState } from '../lib/exam'

interface Props {
  title: string
  /** Questions in this attempt's order, options in this attempt's order. */
  questions: Question[]
  state: ExamState
  onChange: (state: ExamState) => void
  /** `timeUp` is true when the timer ran out. */
  onSubmit: (timeUp: boolean) => void
  onQuit: () => void
}

const LETTERS = 'ABCDEFGH'
const NUMBER_WORDS = ['', 'one', 'two', 'three', 'four', 'five']

export function ExamSession({ title, questions, state, onChange, onSubmit, onQuit }: Props) {
  const [reviewing, setReviewing] = useState(false)
  const [remaining, setRemaining] = useState(state.endsAt === null ? null : state.endsAt - Date.now())
  const submitted = useRef(false)

  const submit = (timeUp: boolean) => {
    if (submitted.current) return
    submitted.current = true
    onSubmit(timeUp)
  }

  useEffect(() => {
    if (state.endsAt === null) return
    const endsAt = state.endsAt
    const tick = () => {
      const left = endsAt - Date.now()
      setRemaining(left)
      if (left <= 0) submit(true)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.endsAt])

  const q = questions[state.index]
  const multi = isMultiSelect(q)
  const selected = state.answers[q.id] ?? []
  const flagged = state.flags.includes(q.id)
  const answeredCount = questions.filter((x) => isAnswered(x, state.answers)).length
  const flaggedCount = state.flags.length

  const goto = (index: number) => {
    onChange({ ...state, index })
    setReviewing(false)
    window.scrollTo({ top: 0 })
  }

  const toggle = (id: string) => {
    let next: string[]
    if (!multi) next = [id]
    else if (selected.includes(id)) next = selected.filter((x) => x !== id)
    else next = selected.length < q.correct.length ? [...selected, id] : selected
    onChange({ ...state, answers: { ...state.answers, [q.id]: next } })
  }

  const toggleFlag = () =>
    onChange({ ...state, flags: flagged ? state.flags.filter((x) => x !== q.id) : [...state.flags, q.id] })

  const confirmSubmit = () => {
    const open = questions.length - answeredCount
    const msg = open > 0 ? `${open} question${open === 1 ? ' is' : 's are'} unanswered. Submit anyway?` : 'Submit your exam?'
    if (confirm(msg)) submit(false)
  }

  const quit = () => {
    if (confirm('Leave this exam? Your progress and timer are saved; you can resume from the exam list.')) onQuit()
  }

  useEffect(() => {
    if (reviewing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'ArrowRight' && state.index < questions.length - 1) return goto(state.index + 1)
      if (e.key === 'ArrowLeft' && state.index > 0) return goto(state.index - 1)
      const k = e.key.toUpperCase()
      if (k === 'F') return toggleFlag()
      const i = /^[1-9]$/.test(k) ? Number(k) - 1 : LETTERS.indexOf(k)
      if (i >= 0 && i < q.options.length) toggle(q.options[i].id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const low = remaining !== null && remaining < 10 * 60_000
  const clock =
    remaining === null ? null : (
      <span className={`exam-clock ${low ? 'low' : ''}`} role="timer" aria-label="Time remaining">
        ⏱ {formatClock(remaining)}
      </span>
    )

  const navigator_ = (
    <div className="exam-nav" role="group" aria-label="Question navigator">
      {questions.map((x, i) => {
        const cls = ['exam-nav-btn']
        if (isAnswered(x, state.answers)) cls.push('answered')
        if (state.flags.includes(x.id)) cls.push('flagged')
        if (!reviewing && i === state.index) cls.push('current')
        return (
          <button
            key={x.id}
            className={cls.join(' ')}
            onClick={() => goto(i)}
            aria-label={`Question ${i + 1}${isAnswered(x, state.answers) ? ', answered' : ', unanswered'}${state.flags.includes(x.id) ? ', flagged' : ''}`}
          >
            {i + 1}
          </button>
        )
      })}
    </div>
  )

  if (reviewing) {
    return (
      <>
        <div className="session-bar">
          <div className="session-meta">
            <strong>{title} — review</strong>
            {clock}
          </div>
        </div>
        <section className="card">
          <h2>Review your answers</h2>
          <p className="muted">
            {answeredCount} of {questions.length} answered · {flaggedCount} flagged for review. Select a question to go
            back to it.
          </p>
          {navigator_}
          <p className="muted small-text">
            <span className="legend answered" /> answered <span className="legend flagged" /> flagged{' '}
            <span className="legend" /> unanswered
          </p>
          <div className="actions spread">
            <button onClick={() => setReviewing(false)}>← Back to questions</button>
            <button className="primary" onClick={confirmSubmit}>
              Submit exam
            </button>
          </div>
        </section>
      </>
    )
  }

  const isLast = state.index === questions.length - 1

  return (
    <>
      <div className="session-bar">
        <div className="session-meta">
          <span>
            Question <strong>{state.index + 1}</strong> of {questions.length}
          </span>
          {clock ?? <span className="muted">Untimed</span>}
        </div>
        <div className="bar thin">
          <div className="bar-fill" style={{ width: `${(answeredCount / questions.length) * 100}%` }} />
        </div>
      </div>

      <section className="card">
        <div className="session-top">
          <span className="tag">{DOMAINS.find((d) => d.id === q.domain)?.name}</span>
          <button
            className={`icon-btn ${flagged ? 'on' : ''}`}
            onClick={toggleFlag}
            aria-pressed={flagged}
            title="Flag this question to revisit (F)"
          >
            {flagged ? '⚑' : '⚐'} <span>{flagged ? 'Flagged' : 'Flag for review'}</span>
          </button>
        </div>

        <p className="question-text">{q.text}</p>
        {multi && (
          <p className="hint">
            Select {NUMBER_WORDS[q.correct.length] ?? q.correct.length} answers ({selected.length}/{q.correct.length})
          </p>
        )}

        <ul className="options">
          {q.options.map((o, i) => (
            <li key={o.id}>
              <label className={`option ${selected.includes(o.id) ? 'selected' : ''}`}>
                <input
                  type={multi ? 'checkbox' : 'radio'}
                  name={q.id}
                  className="visually-hidden"
                  checked={selected.includes(o.id)}
                  onChange={() => toggle(o.id)}
                />
                <span className="letter">{LETTERS[i]}</span>
                <span className="option-body">{o.text}</span>
              </label>
            </li>
          ))}
        </ul>

        <div className="actions spread">
          <button className="link" onClick={quit}>
            Leave exam
          </button>
          <div className="actions" style={{ marginTop: 0 }}>
            <button onClick={() => goto(state.index - 1)} disabled={state.index === 0}>
              ← Previous
            </button>
            {isLast ? (
              <button className="primary" onClick={() => setReviewing(true)}>
                Review &amp; submit →
              </button>
            ) : (
              <button className="primary" onClick={() => goto(state.index + 1)}>
                Next →
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="card">
        <div className="actions spread" style={{ marginTop: 0 }}>
          <strong>
            {answeredCount}/{questions.length} answered
          </strong>
          <button className="small" onClick={() => setReviewing(true)}>
            Review &amp; submit
          </button>
        </div>
        {navigator_}
      </section>
      <p className="muted small-text center">Tip: A–E choose, ←/→ navigate, F flags. No feedback until you submit.</p>
    </>
  )
}
