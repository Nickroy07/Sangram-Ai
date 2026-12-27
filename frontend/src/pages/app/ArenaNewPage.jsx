import { useArenaLanguage } from './ArenaLanguage'
import React, { useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { battlesApi } from '../../services/api'
import { workspaceReturnFromLocation } from '../../utils/workspaceReturn'
import { StudioIcon, debateExamples } from '../../components/ArenaStudio'
import { ModelChoices, useArenaChoices } from './ArenaControls'
import { draftLimits } from './arenaPolicy'

function reasonForRefusal(error, hi) {
  if (hi) {
    if (error.status === 403) return {title:'बहस उपलब्ध नहीं है',message:'खाते का सत्यापन और लाइव बहस की उपलब्धता जाँचें।'}
    if (error.status !== 429) return {title:'बहस शुरू नहीं हो सकी',message:'इंटरनेट कनेक्शन जाँचें और फिर कोशिश करें।'}
    const reset = new Date(error.details?.retry_at)
    const hints = {
      personal: Number.isFinite(reset.getTime()) ?
        'आपकी सीमा ' + reset.toLocaleString('hi-IN') + ' पर फिर खुलेगी। उस समय साझा क्षमता भी उपलब्ध होनी चाहिए।' :
        'हर 24 घंटे में आपके खाते से एक बहस शुरू की जा सकती है।',
      shared:'साझा कोटे की चारों जगहें भर गई हैं। अगली जगह कब खुलेगी, यह तय नहीं है।',
      minute:'अभी बहुत अनुरोध आ रहे हैं। एक मिनट बाद फिर कोशिश करें।',
      requests:'पिछले 24 घंटों की साझा अनुरोध सीमा पूरी हो गई है। बाद में फिर कोशिश करें।'
    }
    return {title:'मुफ़्त सीमा पूरी हुई',message:hints[error.details?.scope] || 'बाद में फिर कोशिश करें।'}
  }
  if (error.status === 403) return {title: 'Battle unavailable', message: 'Check account verification and whether live battles are enabled.'}
  if (error.status !== 429) return {title: 'Could not start this battle', message: 'Check your connection and retry.'}
  const scope = error.details?.scope
  const when = new Date(error.details?.retry_at)
  const advice = {
    personal: Number.isFinite(when.getTime())
      ? 'Your personal limit resets at ' + when.toLocaleString() + '. Shared capacity may still be full.'
      : 'Your account can start one battle in a rolling 24-hour period.',
    shared: 'All four shared slots are in use. The next opening is uncertain.',
    minute: 'The shared request rate is full. Wait a minute before trying again.',
    requests: 'The shared 24-hour request allowance is used up. Try again later.'
  }
  return {title: 'Free beta limit reached', message: advice[scope] || 'Capacity can change. Try again later.'}
}

export function ArenaNewPage() {
  const { user } = useAuth()
  const location = useLocation()
  const search = useMemo(() => new URLSearchParams(workspaceReturnFromLocation(location).draft), [location])
  return <Composer key={location.key} preferences={user?.preferences} search={search} />
}

function Composer({ preferences, search }) {
  const {hi,tr,control,lang}=useArenaLanguage()
  const promptRef = useRef(null)
  const navigate = useNavigate()
  const choices = useArenaChoices(preferences, search)
  const [question, setQuestion] = useState(() => search.get('q') || '')
  const [context, setContext] = useState(() => search.get('context') || '')
  const [expanded, setExpanded] = useState(() => search.has('context'))
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const refusal = failure && reasonForRefusal(failure, hi)
  const inFlight = useRef(false)
  const lastRequest = useRef(null)
  const {length, contextLength, valid} = draftLimits(question, context)
  const canStart = choices.ready && valid && !busy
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
      // An interrupted response may already have started a battle on the server.
      const signature = JSON.stringify(payload)
      if (lastRequest.current?.signature !== signature) {
        lastRequest.current = { signature, id: crypto.randomUUID() }
      }
      const created = await battlesApi.create({ ...payload, clientBattleId: lastRequest.current.id })
      if (!created?.battleId) throw new Error('Missing battle ID')
      navigate('/app/arena/' + encodeURIComponent(created.battleId))
    } catch (err) {
      setFailure({status:err.status, details:err.details})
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

  return <section lang={lang} className="aw-workspace" aria-labelledby="aw-title">
    <header>
      <div className="aw-wave" aria-hidden="true">
        {[0,1].map(side => <svg key={side} viewBox="0 0 125 48" fill="none">
          {Array.from({length: 10}, (_, i) => <path key={i} opacity={0.23 + i * 0.055}
            d={'M0 24 C 34 24 48 ' + (6+i*4) + ' 75 24 S 103 ' + (53-i*6) + ' 125 24'} />)}
        </svg>)}
        <img src="/sangram-logo.png" alt="" width="58" height="58"/>
      </div>
      <h1 id="aw-title">{tr('What should we debate?','किस विषय पर बहस करें?')}</h1>
      <p>{tr('Two models, two perspectives, one synthesis.','दो मॉडल, दो नज़रिए, एक निष्कर्ष।')} {control}</p>
    </header>
    <form onSubmit={start} onKeyDown={shortcut} aria-busy={busy} noValidate>
      <fieldset disabled={busy} className="aw-composer">
        <legend className="aw-sr">{tr('New battle','नई बहस')}</legend>
        <div className="aw-question">
          <label className="aw-sr" htmlFor="prompt-input">{tr('Debate question','बहस का सवाल')}</label>
          <textarea ref={promptRef} id="prompt-input" rows={3} placeholder={tr('Ask a question or describe a decision…','अपना सवाल या निर्णय लिखें…')}
            value={question} onChange={e => setQuestion(e.target.value)} required
            aria-invalid={badQuestion} aria-describedby="aw-count"/>
          <div className="aw-row">
            <button type="button" className="aw-add" aria-expanded={expanded} aria-controls="aw-context"
              onClick={() => setExpanded(!expanded)}>
              <StudioIcon name={expanded ? 'chevron' : 'plus'} size={16}/>
              {expanded ? tr('Hide context','संदर्भ छिपाएँ') : context ? tr('Show context','संदर्भ दिखाएँ') : tr('Add context','संदर्भ जोड़ें')}
            </button>
            <span id="aw-count" className={badQuestion ? 'aw-invalid' : ''}>
              {length < 10 && question ? tr('10 minimum','कम से कम 10') : length + ' / 1,000'}
            </span>
          </div>
          <div id="aw-context" hidden={!expanded}>
            <label htmlFor="context-input">{tr('Context','संदर्भ')}</label>
            <textarea id="context-input" rows={2} value={context} placeholder={tr('Add constraints or background…','सीमाएँ या पृष्ठभूमि जोड़ें…')}
              onChange={e => setContext(e.target.value)} aria-invalid={badContext} aria-describedby="aw-context-count"/>
          </div>
          <p id="aw-context-count" hidden={!expanded && !badContext} className={badContext ? 'aw-invalid' : ''}>
            {badContext ? tr('Shorten context to 4,000 characters. ','संदर्भ को 4,000 अक्षरों तक सीमित रखें। ') : ''}{contextLength} / 4,000
          </p>
        </div>
        {!question && <div className="aw-examples" aria-label="Sample debate questions">
          {debateExamples.map(({label, question}) => <button key={label} type="button"
            onClick={() => { setQuestion(question); promptRef.current?.focus() }}>{label}</button>)}
        </div>}
        <ModelChoices choices={choices} hi={hi}/>
        {failure && <div role="alert" className="aw-warning">
          <strong>{refusal.title}</strong>
          <p>{refusal.message} {tr('Your draft is still here.','आपका मसौदा अभी यहीं है।')}</p>
        </div>}
        <div className="aw-actions">
          <span className="aw-key"><kbd>Ctrl</kbd> or <kbd>⌘</kbd> + <kbd>Enter</kbd></span>
          <button type="submit" className="aw-primary" disabled={!canStart}>
            {busy ? tr('Starting…','शुरू हो रहा है…') : failure ? tr('Retry battle','फिर से कोशिश करें') : tr('Start battle','बहस शुरू करें')} <StudioIcon name="arrow"/>
          </button>
        </div>
      </fieldset>
    </form>
    <footer>
      <p>{tr('Free beta · 1 battle per account and 4 across Sangram every 24 hours. Accepted attempts count even if they fail. Shared request capacity can change.','हर 24 घंटे में एक खाते से एक बहस और कुल चार बहसें हो सकती हैं। स्वीकृत प्रयास असफल होने पर भी गिने जाते हैं।')}</p>
      <p>{tr('Your question, context and replies go to OpenRouter and its providers. Avoid sensitive data.','सवाल, संदर्भ और जवाब OpenRouter और उसके प्रदाताओं को भेजे जाते हैं। संवेदनशील जानकारी न लिखें।')}</p>
    </footer>
  </section>
}
