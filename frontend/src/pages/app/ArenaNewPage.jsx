import React, { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { catalogApi, battlesApi } from '../../services/api'
import { StudioIcon } from '../../components/ArenaStudio'
import { Button } from '../../components/common/Button'

const promptSuggestions = {
  Engineering: [
    { title: 'Architecture decision', question: 'When should a growing startup move from a modular monolith to microservices?' },
    { title: 'Build or buy', question: 'Should our team build an internal search service or use a managed provider?' },
  ],
  Research: [
    { title: 'Evaluate evidence', question: 'What evidence would distinguish a real productivity gain from a novelty effect in an AI pilot?' },
    { title: 'Study design', question: 'How should we test whether a new onboarding flow improves long-term retention?' },
  ],
  Writing: [
    { title: 'Find the right structure', question: 'Should a technical proposal lead with the recommendation or the evidence behind it?' },
    { title: 'Balance clarity and nuance', question: 'How can we explain the risks of an AI feature clearly without overwhelming new users?' },
  ],
  Business: [
    { title: 'Pricing strategy', question: 'Should a new software product launch with a free plan or a time-limited trial?' },
    { title: 'Market focus', question: 'Should an early-stage team focus on one customer segment or serve several adjacent segments?' },
  ],
}

function ModelPanel({ slot, models, archetypes, model, otherModel, lens, setModel, setLens }) {
  const first = slot === 'a'
  const selected = models.find((item) => item.id === model)
  return <fieldset className={`studio-model studio-model-${slot} ${model ? 'has-selection' : ''}`}>
    <legend><span />{first ? 'Model A' : 'Model B'} <small>{first ? 'Opens the debate' : 'Challenges the case'}</small></legend>
    <div className="studio-model-identity" aria-live="polite">
      <div className="studio-model-monogram" style={{ '--identity-accent': selected?.accent?.color || '#00dcca' }} aria-hidden="true">{selected?.name?.slice(0, 1) || '?'}</div>
      <div><strong>{selected?.name || 'Select a model'}</strong><span>{selected ? `${selected.provider} · ${selected.modelLabel}` : 'Choose an available model below'}</span></div>
      {selected && <span className="studio-model-selected">Selected</span>}
    </div>
    {selected?.desc && <p className="studio-model-description">{selected.desc}</p>}
    <div className="studio-model-choice-label">Choose model</div>
    <div className="studio-model-options" role="group" aria-label={`Choose ${first ? 'Model A' : 'Model B'}`}>
      {models.map((item) => <button key={item.id} type="button" disabled={!item.is_available} aria-pressed={model === item.id}
        onClick={() => setModel(item.id)} style={{ '--identity-accent': item.accent?.color || '#00dcca' }}>
        <span className="studio-model-option-dot" aria-hidden="true" />
        <span>{item.name}</span>
        <small>{!item.is_available ? 'Unavailable' : item.id === otherModel ? 'Swap' : model === item.id ? 'Selected' : 'Select'}</small>
      </button>)}
    </div>
    <label htmlFor={`debate-lens-${slot}`}>Perspective</label>
    <select id={`debate-lens-${slot}`} value={lens} onChange={(e) => setLens(e.target.value)}>
      <option value="" disabled>Select a perspective</option>
      {archetypes.map((a) => <option key={a.id} value={a.id}>{a.name} — {a.lens}</option>)}
    </select>
  </fieldset>
}

export function ArenaNewPage() {
  const { user } = useAuth()
  const [search] = useSearchParams()
  const [models, setModels] = useState([])
  const [archetypes, setArchetypes] = useState([])
  const [catalogError, setCatalogError] = useState('')
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [modelA, setModelA] = useState('')
  const [modelB, setModelB] = useState('')
  const [archetypeA, setArchetypeA] = useState('')
  const [archetypeB, setArchetypeB] = useState('')
  const [prompt, setPrompt] = useState(() => search.get('q') || '')
  const [context, setContext] = useState(() => search.get('context') || '')
  const [contextVisible, setContextVisible] = useState(() => search.has('context'))
  const [loading, setLoading] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [suggestionCategory, setSuggestionCategory] = useState('Engineering')
  const [guideOpen, setGuideOpen] = useState(() => {
    try { return window.localStorage.getItem('sangram-arena-guide-dismissed') !== '1' } catch { return true }
  })
  const promptRef = useRef(null)
  const modelHeadingRef = useRef(null)
  const contextRef = useRef(null)
  const contextInputRef = useRef(null)
  const formRef = useRef(null)
  const submittingRef = useRef(false)
  const navigate = useNavigate()
  const { showToast } = useToast()
  const preferredModel = search.get('m1')

  useEffect(() => {
    let active = true
    Promise.all([catalogApi.models(), catalogApi.archetypes()]).then(([modelList, archetypeList]) => {
      if (!active) return
      // Never expose paid or non-OpenRouter catalog entries in the free beta.
      const betaModels = modelList.filter((model) => model.provider === 'OpenRouter' && ['ember', 'nemotron'].includes(model.id))
      setModels(betaModels)
      setArchetypes(archetypeList)
      const available = betaModels.filter((model) => model.is_available)
      const first = available.find((m) => m.id === preferredModel) || available[0]
      setModelA(first?.id || '')
      setModelB(available.find((m) => m.id !== first?.id)?.id || '')
      setArchetypeA(archetypeList[0]?.id || '')
      setArchetypeB(archetypeList[1]?.id || archetypeList[0]?.id || '')
    }).catch((error) => { if (active) setCatalogError(error.message) })
      .finally(() => { if (active) setCatalogLoading(false) })
    return () => { active = false }
  }, [preferredModel, loadAttempt])

  if (user?.email_verified === false) {
    return <Navigate to="/auth/verify-email" replace state={{ fromArena: true }} />
  }

  const ready = Boolean(modelA && modelB && modelA !== modelB && archetypeA && archetypeB && !catalogError && !catalogLoading)
  const promptLength = [...prompt.trim()].length
  const contextLength = [...context].length
  const promptValid = promptLength >= 10 && promptLength <= 1000
  const contextValid = contextLength <= 4000
  const canSubmit = ready && promptValid && contextValid && !loading
  const promptHint = promptLength === 0
    ? 'Start with a decision or trade-off. Include the outcome you care about.'
    : promptLength < 10
      ? 'Add a little more detail so both models have a question to answer.'
      : promptLength > 1000
        ? 'Shorten your question to 1,000 characters. Put extra detail in context.'
      : !context.trim()
        ? 'Good question. Add a constraint below if the answer depends on your situation.'
        : 'Your question and context are ready for both models.'

  function dismissGuide() {
    setGuideOpen(false)
    try { window.localStorage.setItem('sangram-arena-guide-dismissed', '1') } catch { /* Storage may be unavailable. */ }
  }

  function loadStarterQuestion() {
    setSuggestionCategory('Engineering')
    setPrompt(promptSuggestions.Engineering[0].question)
    setSubmitError('')
    promptRef.current?.focus()
    promptRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  }

  function reviewMatchup() {
    modelHeadingRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    modelHeadingRef.current?.focus({ preventScroll: true })
  }

  function addContext() {
    setContextVisible(true)
    if (contextRef.current) contextRef.current.open = true
    requestAnimationFrame(() => contextInputRef.current?.focus())
  }

  function swapSides() {
    setModelA(modelB)
    setModelB(modelA)
    setArchetypeA(archetypeB)
    setArchetypeB(archetypeA)
  }

  function chooseModel(slot, id) {
    if (slot === 'a' && id === modelB || slot === 'b' && id === modelA) {
      swapSides()
    } else if (slot === 'a') {
      setModelA(id)
    } else {
      setModelB(id)
    }
  }

  async function handleStartBattle(e) {
    e.preventDefault()
    if (!canSubmit || submittingRef.current) return
    submittingRef.current = true
    try {
      setLoading(true)
      setSubmitError('')
      const created = await battlesApi.create({ question: prompt.trim(), modelA, modelB, archetypeA, archetypeB, context })
      navigate(`/app/arena/${created.battleId}`)
    } catch (err) {
      const message = err.message || 'Could not start the debate. Your draft is still here.'
      setSubmitError(message)
      showToast(message, 'error')
    } finally {
      submittingRef.current = false
      setLoading(false)
    }
  }

  return <div className="studio-workspace">
    <header className="studio-workspace-heading">
      <div className="studio-workspace-mark"><StudioIcon name="arena" size={24} /></div>
      <p className="studio-kicker">New debate</p>
      <h1>What should the models debate?</h1>
      <p>Ask one useful question. Model A opens, Model B challenges, and you get a synthesis.</p>
    </header>
    {guideOpen && <aside className="studio-first-guide" aria-label="Your first debate guide">
      <div className="studio-first-guide-content"><span className="studio-guide-kicker">Quick start</span><h2>Get your first debate ready</h2>
        <p>Pick a starting point. You can edit the question, models, and context before you run anything.</p>
        <div className="studio-quick-actions">
          <button type="button" onClick={loadStarterQuestion}><StudioIcon name="spark" size={17} /><span><strong>Use a sample question</strong><small>Fill the editable prompt</small></span><StudioIcon name="arrow" size={15} /></button>
          <button type="button" onClick={reviewMatchup}><StudioIcon name="models" size={17} /><span><strong>Review the matchup</strong><small>Check Model A and Model B</small></span><StudioIcon name="arrow" size={15} /></button>
          <button type="button" onClick={addContext}><StudioIcon name="file" size={17} /><span><strong>Add useful context</strong><small>Share constraints or goals</small></span><StudioIcon name="arrow" size={15} /></button>
        </div></div>
      <button className="studio-guide-dismiss" type="button" onClick={dismissGuide} aria-label="Dismiss first debate guide">Dismiss</button>
    </aside>}
    <ol className="studio-setup-steps" aria-label="Debate setup progress">
      <li className={promptValid ? 'is-done' : 'is-current'}><b>1</b> Ask a question</li>
      <li className={ready ? 'is-done' : 'is-current'}><b>2</b> Check the matchup</li>
      <li className={canSubmit ? 'is-current' : ''}><b>3</b> Start the debate</li>
    </ol>
    <form ref={formRef} onSubmit={handleStartBattle} className="studio-arena-form">
      <div className="studio-composer">
        <label htmlFor="prompt-input" className="studio-sr-only">Debate question</label>
        <textarea ref={promptRef} id="prompt-input" rows={3} placeholder="Ask a question, compare options, or describe a trade-off…" value={prompt}
          onChange={(e) => { setPrompt(e.target.value); setSubmitError('') }} maxLength={1000} aria-describedby="prompt-guidance prompt-count prompt-hint" aria-invalid={promptLength > 0 && !promptValid}
          onKeyDown={(e) => { if (!e.nativeEvent.isComposing && (e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); if (canSubmit) e.currentTarget.form.requestSubmit() } }} />
        <div className="studio-composer-meta"><span id="prompt-guidance">10–1,000 characters · Ask one clear question</span><span id="prompt-count" className={promptValid ? '' : 'is-invalid'}>{promptLength}/1,000</span></div>
        <div className="studio-composer-toolbar">
          <div><StudioIcon name="arena" size={17} /> Two-model debate</div>
          <span className="studio-shortcut">Ctrl / ⌘ + Enter</span>
          <Button type="submit" className="studio-run" loading={loading} disabled={!canSubmit} iconRight={<StudioIcon name="send" size={17} />}>Start debate</Button>
        </div>
      </div>
      <p id="prompt-hint" className="studio-contextual-hint"><StudioIcon name="spark" size={15} />{promptHint}</p>
      {!promptValid && prompt.trim().length > 0 && <p className="studio-validation-note" role="status">Your question must be between 10 and 1,000 characters.</p>}
      {submitError && <div className="auth-alert error-alert studio-submit-error" role="alert">{submitError} <button className="studio-retry" type="button" onClick={() => formRef.current?.requestSubmit()}>Retry</button></div>}
      <section className="studio-prompt-suggestions" aria-labelledby="studio-suggestions-title">
        <div className="studio-suggestions-heading"><div><h2 id="studio-suggestions-title">Need a starting point?</h2><p>Choose a category, then make the question your own.</p></div><span>Editable examples</span></div>
        <div className="studio-suggestion-categories" role="group" aria-label="Prompt suggestion category">
          {Object.keys(promptSuggestions).map((category) => <button key={category} type="button" aria-pressed={suggestionCategory === category}
            onClick={() => setSuggestionCategory(category)}>{category}</button>)}
        </div>
        <div className="studio-suggestions" role="group" aria-label={`${suggestionCategory} question suggestions`}>
          {promptSuggestions[suggestionCategory].map((entry) => <button key={entry.title} type="button" aria-pressed={prompt === entry.question}
            onClick={() => { setPrompt(entry.question); setSubmitError(''); promptRef.current?.focus() }}>
            <span>{entry.title}</span><StudioIcon name="arrow" size={15}/>
            <span>{entry.question}</span>
          </button>)}
        </div>
      </section>
      <div className="studio-model-heading"><h2 ref={modelHeadingRef} tabIndex={-1}>Model A vs Model B</h2><span>Two distinct models, one shared question</span></div>
      {models.length > 0 && <p className="studio-catalog-note">
        Free beta · One battle per verified account and four across Sangram every 24 hours.
        Failed attempts count. Your question, context and debate replies go to OpenRouter and its model providers. Avoid sensitive data.
      </p>}
      {catalogLoading && <p className="studio-catalog-note" role="status">Loading models and perspectives…</p>}
      {catalogError && <div className="auth-alert error-alert" role="alert">{catalogError} <button className="studio-retry" type="button" onClick={() => { setCatalogError(''); setCatalogLoading(true); setLoadAttempt((n) => n + 1) }}>Try again</button></div>}
      {!catalogLoading && !catalogError && !ready && <p className="studio-catalog-note" role="status">Two available models and at least one perspective are required. Check your provider configuration.</p>}
      <div className="studio-model-grid">
        <ModelPanel slot="a" models={models} archetypes={archetypes} model={modelA} otherModel={modelB} lens={archetypeA} setModel={(id) => chooseModel('a', id)} setLens={setArchetypeA} />
        <button type="button" className="studio-swap-models" onClick={swapSides} disabled={!modelA || !modelB} aria-label="Swap Model A and Model B with their perspectives" title="Swap models and perspectives">
          <span aria-hidden="true">⇄</span><small>Swap</small>
        </button>
        <ModelPanel slot="b" models={models} archetypes={archetypes} model={modelB} otherModel={modelA} lens={archetypeB} setModel={(id) => chooseModel('b', id)} setLens={setArchetypeB} />
      </div>
      <details ref={contextRef} className="studio-context" open={contextVisible} onToggle={(e) => setContextVisible(e.currentTarget.open)}>
        <summary>Add context <span>Optional</span><StudioIcon name="chevron" size={17}/></summary>
        <label className="studio-sr-only" htmlFor="context-input">Supporting context</label>
        <textarea ref={contextInputRef} id="context-input" rows={3} maxLength={4000} value={context} onChange={(e) => setContext(e.target.value)} aria-describedby="context-count" placeholder="Share constraints, background, or how you’ll judge the answer." />
        <div className="studio-context-meta"><span id="context-count">{contextLength}/4,000</span>{!contextValid && <span role="alert">Context is too long.</span>}</div>
      </details>
    </form>
    <p className="studio-arena-footnote">Model output can be wrong. Verify important claims before acting.</p>
  </div>
}
