import React, { useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { battlesApi } from '../../services/api'
import { workspaceReturnFromLocation } from '../../utils/workspaceReturn'
import { StudioIcon, debateExamples } from '../../components/ArenaStudio'
import { ModelChoices, useArenaChoices } from './ArenaControls'
import { draftLimits } from './arenaPolicy'
import { ImportText } from './ImportText'
import { CapacityNotice, useBattleCapacity } from './BattleCapacity'
import { inputBytes } from './fileText'

export function ArenaNewPage() {
  const { user } = useAuth()
  const location = useLocation()
  const search = useMemo(() => new URLSearchParams(workspaceReturnFromLocation(location).draft), [location])
  return <Composer key={location.key} preferences={user?.preferences} search={search} />
}

function Composer({ preferences, search }) {
  const promptRef = useRef(null)
  const navigate = useNavigate()
  const choices = useArenaChoices(preferences, search)
  const [question, setQuestion] = useState(() => search.get('q') || '')
  const [context, setContext] = useState(() => search.get('context') || '')
  const [expanded, setExpanded] = useState(() => search.has('context'))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const inFlight = useRef(false)
  const lastRequest = useRef(null)
  const {length, contextLength, valid} = draftLimits(question, context)
  const [consent, setConsent] = useState(false)
  const [activeFile, setActiveFile] = useState(null)
  const groq = choices.models[0]?.provider === 'Groq'
  const capacity = useBattleCapacity(groq)
  const draft = JSON.stringify([question,context,choices.order,choices.perspectives])
  const issue = failure?.draft === draft ? failure.message : null
  const bytes = inputBytes(question, context)
  const tooLong = groq && bytes > 1600
  const canStart = choices.ready && valid && !busy && !capacity.limit && !capacity.checking && !activeFile && !tooLong && (!groq || consent)
  const fileProps = { groq, active:activeFile, onActive:setActiveFile }
  const badQuestion = length > 1000 || (question.length > 0 && length < 10)
  const badContext = contextLength > 4000

  async function start(event) {
    event.preventDefault()
    if (inFlight.current || !canStart) return
    inFlight.current = true
    setBusy(true)
    setFailure(null)
    try {
      const [modelA, modelB] = choices.order
      const [archetypeA, archetypeB] = choices.perspectives
      const payload = { question: question.trim(), context, modelA, modelB, archetypeA, archetypeB }
      if (groq && consent) payload.consent = 'groq-v1'
      // An interrupted response may already have started a battle on the server.
      const signature = JSON.stringify(payload)
      if (lastRequest.current?.signature !== signature) {
        lastRequest.current = { signature, id: crypto.randomUUID() }
      }
      const created = await battlesApi.create({ ...payload, clientBattleId: lastRequest.current.id })
      if (!created?.battleId) throw new Error('Missing battle ID')
      navigate('/app/arena/' + encodeURIComponent(created.battleId))
    } catch (err) {
      if (err.status === 429 && capacity.denied(err.details, err.message)) {
        requestAnimationFrame(() => document.querySelector('.sg-capacity')?.focus())
      } else {
        const message = {
          401: 'Your session expired. Sign in again to start a battle.',
          403: 'This matchup is unavailable. Check access and model availability.',
          422: 'Check your question, context and model selections.',
          429: err.message || 'The free limit was reached. Try again later.',
        }[err.status] || 'Start not confirmed. Check History before retrying this draft.'
        setFailure({ draft, message })
      }
      inFlight.current = false
      setBusy(false)
    }
  }

  function shortcut(event) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
      event.preventDefault()
      if (!event.repeat && canStart) event.currentTarget.requestSubmit()
    }
  }

  return <section className="aw-workspace" aria-labelledby="aw-title">
    <header>
      <div className="aw-wave" aria-hidden="true">
        {[0,1].map(side => <svg key={side} viewBox="0 0 125 48" fill="none">
          {Array.from({length: 10}, (_, i) => <path key={i} opacity={0.23 + i * 0.055}
            d={'M0 24 C 34 24 48 ' + (6+i*4) + ' 75 24 S 103 ' + (53-i*6) + ' 125 24'} />)}
        </svg>)}
        <img src="/sangram-logo.png" alt="" width="58" height="58"/>
      </div>
      <h1 id="aw-title">What should we debate?</h1>
      <p>Two models, two perspectives, one synthesis.</p>
    </header>
    <form onSubmit={start} onKeyDown={shortcut} aria-busy={busy} noValidate>
      <fieldset disabled={busy} className="aw-composer">
        <legend className="aw-sr">New battle</legend>
        <CapacityNotice capacity={capacity}/>
        <div className="aw-question">
          <div className="sg-field-head">
            <label htmlFor="prompt-input">Question</label>
            <ImportText {...fileProps} field="question" current={question} other={context}
              onInsert={text => { setQuestion(text); setConsent(false); promptRef.current.focus() }}/>
          </div>
          <textarea ref={promptRef} id="prompt-input" rows={3} placeholder="Ask a question or describe a decision…"
            value={question} onChange={e => setQuestion(e.target.value)} required
            aria-invalid={badQuestion} aria-describedby="aw-count sg-file-info"/>
          <div className="aw-row">
            <button type="button" className="aw-add" disabled={activeFile === 'context'} aria-expanded={expanded} aria-controls="aw-context"
              onClick={() => setExpanded(!expanded)}>
              <StudioIcon name={expanded ? 'chevron' : 'plus'} size={16}/>
              {expanded ? 'Hide context' : context ? 'Show context' : 'Add context'}
            </button>
            <span id="aw-count" className={badQuestion ? 'aw-invalid' : ''}>
              {length < 10 && question ? '10 minimum' : length + ' / 1,000'}
            </span>
          </div>
          <div id="aw-context" hidden={!expanded}>
            <div className="sg-field-head">
              <label htmlFor="context-input">Context</label>
              <ImportText {...fileProps} field="context" current={context} other={question}
                onInsert={text => { setContext(text); setConsent(false); document.getElementById('context-input').focus() }}/>
            </div>
            <textarea id="context-input" rows={2} value={context} placeholder="Add constraints or background…"
              onChange={e => setContext(e.target.value)} aria-invalid={badContext} aria-describedby="aw-context-count sg-file-info"/>
          </div>
          <p id="aw-context-count" hidden={!expanded && !badContext} className={badContext ? 'aw-invalid' : ''}>
            {badContext ? 'Shorten context to 4,000 characters. ' : ''}{contextLength} / 4,000
          </p>
        </div>
        <div className="sg-file-help" id="sg-file-info"><span>TXT, MD, CSV, JSON or text PDF · 2 MB max</span>
          {groq && <span className={tooLong ? 'aw-invalid' : ''}>{bytes} / 1,600 bytes combined</span>}
        </div>
        {!question && !activeFile && <div className="aw-examples" aria-label="Sample debate questions">
          {debateExamples.map(({label, question}) => <button key={label} type="button"
            onClick={() => { setQuestion(question); promptRef.current?.focus() }}>{label}</button>)}
        </div>}
        <ModelChoices choices={choices}/>
        {tooLong && <p className="aw-invalid" role="alert">Shorten your question and context to 1,600 bytes combined.</p>}
        {groq && !capacity.limit && <label className="aw-consent">
          <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
          <span>I agree to send my question, context and debate replies to Groq and save them in my Sangram history.
          Groq may retain content for safety and reliability. Leave out private information.</span>
        </label>}
        {issue && !capacity.limit && <div role="alert" className="aw-warning">
          <strong>{issue}</strong>
          <p>Your draft is still here.</p>
        </div>}
        {!capacity.limit && <div className="aw-actions">
          <span className="aw-key"><kbd>Ctrl</kbd> or <kbd>⌘</kbd> + <kbd>Enter</kbd></span>
          <button type="submit" className="aw-primary" disabled={!canStart}>
            {busy ? 'Starting…' : issue ? 'Retry battle' : 'Start battle'} <StudioIcon name="arrow"/>
          </button>
        </div>}
      </fieldset>
    </form>
    <footer>
      <p>Free beta · 1 battle per account and 4 across Sangram every 24 hours. Failed attempts count.</p>
      {groq ? <p>AI can make mistakes. Check important claims. <a href="/privacy">Privacy</a></p> :
        choices.ready && <p>Your question, context and replies go to OpenRouter and its providers. Avoid sensitive data.</p>}
    </footer>
  </section>
}
