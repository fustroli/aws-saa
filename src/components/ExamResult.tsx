import { useState } from 'react'
import type { CSSProperties } from 'react'
import { DOMAINS } from '../types'
import type { Question } from '../types'
import { accuracyLevel, isCorrect, percent } from '../lib/quiz'
import { PASS_SCORE, type ExamScore, type ExamState } from '../lib/exam'
import { buildStudyPrompt } from '../lib/studyPrompt'
import { CopyPromptButton } from './CopyPromptButton'

interface Props {
  title: string
  questions: Question[]
  state: ExamState
  score: ExamScore
  timeUp: boolean
  onList: () => void
  onHome: () => void
}

type Filter = 'all' | 'wrong' | 'flagged'
const LETTERS = 'ABCDEFGH'

export function ExamResult({ title, questions, state, score, timeUp, onList, onHome }: Props) {
  const [filter, setFilter] = useState<Filter>('wrong')
  const pct = percent(score)
  const band = accuracyLevel(pct)
  const rows = questions
    .map((q, i) => ({ q, n: i + 1, selected: state.answers[q.id] ?? [] }))
    .map((r) => ({ ...r, ok: isCorrect(r.q, r.selected), flagged: state.flags.includes(r.q.id) }))
  const shown = rows.filter((r) => filter === 'all' || (filter === 'wrong' ? !r.ok : r.flagged))

  return (
    <>
      <section className="card center">
        <h2>{title} — results</h2>
        {timeUp && <p className="bad-text">Time ran out — your exam was submitted automatically.</p>}
        <div className={`ring ${band}`} style={{ '--pct': pct } as CSSProperties}>
          <span>{score.scaled}</span>
        </div>
        <p className="score">{score.passed ? 'Pass' : 'Not yet'} · estimated score {score.scaled}/1000 (pass {PASS_SCORE})</p>
        <p className="muted">
          {score.correct} of {score.total} correct ({pct}%). The real exam uses a scaled score and unscored items, so
          treat this as an estimate.
        </p>
        <div className="actions centered">
          <button className="primary" onClick={onList}>
            All exams
          </button>
          <button onClick={onHome}>Back to home</button>
        </div>
      </section>

      <section className="card">
        <h2>By domain</h2>
        {DOMAINS.map((d) => {
          const acc = score.byDomain[d.id]
          const p = percent(acc)
          return (
            <div className="stat-row" key={d.id}>
              <div className="stat-label">
                <span>{d.name}</span>
                <span className="muted">
                  {p}% · {acc.correct}/{acc.total}
                </span>
              </div>
              <div className="bar">
                <div className={`bar-fill ${accuracyLevel(p)}`} style={{ width: `${Math.max(p, 2)}%` }} />
              </div>
            </div>
          )
        })}
      </section>

      <section className="card">
        <h2>Review questions</h2>
        <div className="segmented" role="group">
          {(
            [
              ['wrong', `Missed (${rows.filter((r) => !r.ok).length})`],
              ['flagged', `Flagged (${rows.filter((r) => r.flagged).length})`],
              ['all', `All (${rows.length})`],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button key={id} className={filter === id ? 'active' : ''} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>

        {shown.length === 0 && <p className="muted">Nothing here.</p>}
        {shown.map(({ q, n, selected, ok, flagged }) => (
          <article key={q.id} className="exam-review">
            <div className="session-top">
              <span className="tag">
                {n}. {DOMAINS.find((d) => d.id === q.domain)?.name}
              </span>
              <span className={ok ? 'ok-text' : 'bad-text'}>
                {ok ? '✓ Correct' : selected.length === 0 ? '✗ Unanswered' : '✗ Incorrect'}
                {flagged && ' · ⚑'}
              </span>
            </div>
            <p className="question-text">{q.text}</p>
            <ul className="options">
              {q.options.map((o, i) => {
                const cls = ['option']
                if (q.correct.includes(o.id)) cls.push('correct')
                else if (selected.includes(o.id)) cls.push('wrong')
                else cls.push('dim')
                return (
                  <li key={o.id}>
                    <div className={cls.join(' ')}>
                      <span className="letter">{LETTERS[i]}</span>
                      <span className="option-body">
                        {o.text}
                        {o.note && <span className="note">{o.note}</span>}
                      </span>
                      {q.correct.includes(o.id) && <span className="verdict ok">✓</span>}
                      {!q.correct.includes(o.id) && selected.includes(o.id) && <span className="verdict bad">✗</span>}
                    </div>
                  </li>
                )
              })}
            </ul>
            <div className={`feedback ${ok ? 'ok' : 'bad'}`}>
              <div className="feedback-head">
                <strong>Explanation</strong>
                <CopyPromptButton text={buildStudyPrompt(q, selected, ok)} />
              </div>
              <p>{q.explanation}</p>
            </div>
          </article>
        ))}
      </section>
    </>
  )
}
