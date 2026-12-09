import { useState } from 'react'

export function CopyPromptButton({ text }: { text: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setStatus('copied'),
      () => setStatus('failed'),
    )
  const label = { idle: '📋 Copy study prompt', copied: '✓ Copied', failed: 'Copy failed' }[status]
  return (
    <button className="small" onClick={copy} title="Copy a prompt to paste into an AI assistant for deeper study">
      {label}
    </button>
  )
}
