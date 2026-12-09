import { useState } from 'react'
import { QUESTIONS } from './data/questions'
import { useProgress } from './useProgress'
import { Home } from './components/Home'
import { Setup, type Mode } from './components/Setup'
import { Session, type SessionResult } from './components/Session'
import { Summary } from './components/Summary'
import { SyncPanel } from './components/SyncPanel'
import { ExamList } from './components/ExamList'
import { ExamSession } from './components/ExamSession'
import { ExamResult } from './components/ExamResult'
import { EXAMS } from './data/exams'
import {
  examQuestions,
  loadExamRecords,
  loadExamState,
  saveExamRecord,
  saveExamState,
  scoreExam,
  startExam,
  type Exam,
  type ExamScore,
  type ExamState,
} from './lib/exam'
import type { Question } from './types'

type View =
  | { name: 'home' }
  | { name: 'setup'; mode: Mode }
  | { name: 'session'; mode: Mode; questions: Question[] }
  | { name: 'summary'; mode: Mode; results: SessionResult[] }
  | { name: 'exams' }
  | { name: 'exam'; exam: Exam; questions: Question[] }
  | { name: 'examResult'; exam: Exam; questions: Question[]; state: ExamState; score: ExamScore; timeUp: boolean }

export default function App() {
  const [view, setView] = useState<View>({ name: 'home' })
  const { progress, recordAttempt, toggleBookmark, reset, sync, createSyncId, linkSyncId, disconnect, syncNow } =
    useProgress()
  const goHome = () => setView({ name: 'home' })

  // Exam attempt in progress; persisted on every change so a refresh resumes it.
  const [examState, setExamState] = useState<ExamState | null>(() => loadExamState())
  const [examRecords, setExamRecords] = useState(() => loadExamRecords())
  const updateExamState = (next: ExamState | null) => {
    setExamState(next)
    saveExamState(next)
  }

  const beginExam = (exam: Exam, state: ExamState) => {
    const questions = examQuestions(exam, state)
    if (!questions) {
      updateExamState(null)
      return setView({ name: 'exams' })
    }
    updateExamState(state)
    setView({ name: 'exam', exam, questions })
  }

  const resumeExam = () => {
    const exam = EXAMS.find((e) => e.id === examState?.examId)
    if (exam && examState) beginExam(exam, examState)
    else updateExamState(null)
  }

  const submitExam = (exam: Exam, questions: Question[], state: ExamState, timeUp: boolean) => {
    const score = scoreExam(questions, state.answers)
    setExamRecords(saveExamRecord({ ...score, examId: exam.id, finishedAt: Date.now(), timed: state.endsAt !== null }))
    updateExamState(null)
    setView({ name: 'examResult', exam, questions, state, score, timeUp })
  }

  return (
    <main className="container">
      <header className="app-header">
        <button className="brand" onClick={goHome}>
          <span className="brand-badge">SAA</span>
          <span>
            AWS Solutions Architect
            <small>Associate (SAA-C03) practice</small>
          </span>
        </button>
      </header>

      {view.name === 'home' && (
        <Home
          questions={QUESTIONS}
          progress={progress}
          synced={sync.id !== null}
          syncPanel={
            <SyncPanel
              sync={sync}
              onCreate={createSyncId}
              onLink={linkSyncId}
              onDisconnect={disconnect}
              onSyncNow={syncNow}
            />
          }
          onStart={(mode) => setView({ name: 'setup', mode })}
          examsAvailable={EXAMS.length > 0}
          examInProgress={examState !== null}
          onExams={() => setView({ name: 'exams' })}
          onReset={reset}
        />
      )}

      {view.name === 'setup' && (
        <Setup
          mode={view.mode}
          questions={QUESTIONS}
          progress={progress}
          onStart={(questions) => setView({ name: 'session', mode: view.mode, questions })}
          onCancel={goHome}
        />
      )}

      {view.name === 'session' && (
        <Session
          questions={view.questions}
          bookmarks={progress.bookmarks}
          onAnswer={recordAttempt}
          onToggleBookmark={toggleBookmark}
          onFinish={(results) => setView({ name: 'summary', mode: view.mode, results })}
          onQuit={goHome}
        />
      )}

      {view.name === 'summary' && (
        <Summary
          results={view.results}
          onAgain={() => setView({ name: 'setup', mode: view.mode })}
          onHome={goHome}
        />
      )}

      {view.name === 'exams' && (
        <ExamList
          exams={EXAMS}
          records={examRecords}
          inProgress={examState}
          onStart={(exam, timed) => beginExam(exam, startExam(exam, timed))}
          onResume={resumeExam}
          onBack={goHome}
        />
      )}

      {view.name === 'exam' && examState && (
        <ExamSession
          key={view.exam.id}
          title={view.exam.title}
          questions={view.questions}
          state={examState}
          onChange={updateExamState}
          onSubmit={(timeUp) => submitExam(view.exam, view.questions, examState, timeUp)}
          onQuit={() => setView({ name: 'exams' })}
        />
      )}

      {view.name === 'examResult' && (
        <ExamResult
          title={view.exam.title}
          questions={view.questions}
          state={view.state}
          score={view.score}
          timeUp={view.timeUp}
          onList={() => setView({ name: 'exams' })}
          onHome={goHome}
        />
      )}
    </main>
  )
}
