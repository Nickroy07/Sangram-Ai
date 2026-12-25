import React, { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { catalogApi, battlesApi } from '../../services/api'
import { StudioIcon, debateExamples } from '../../components/ArenaStudio'
import { Button } from '../../components/common/Button'

function ModelPanel({ slot, models, archetypes, model, otherModel, lens, setModel, setLens }) {
  const first = slot === 'a'
  return <fieldset className={`studio-model studio-model-${slot}`}>
    <legend><span />{first ? 'Model A' : 'Model B'}</legend>
    <label htmlFor={`debate-model-${slot}`}>Model</label>
    <select id={`debate-model-${slot}`} value={model} onChange={(e) => setModel(e.target.value)}>
      <option value="" disabled>Select a model</option>
      {models.map((m) => <option key={m.id} value={m.id} disabled={!m.is_available || m.id === otherModel}>{m.name} ({m.provider}){!m.is_available ? ' · unavailable' : ''}</option>)}
    </select>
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
  const [loadAttempt, setLoadAttempt] = useState(0)
  const promptRef = useRef(null)
  const navigate = useNavigate()
  const { showToast } = useToast()
  const preferredModel = search.get('m1')

  useEffect(() => {
    let active = true
    Promise.all([catalogApi.models(), catalogApi.archetypes()]).then(([modelList, archetypeList]) => {
      if (!active) return
      setModels(modelList)
      setArchetypes(archetypeList)
      const available = modelList.filter((model) => model.is_available)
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
    const query = search.toString()
    return <Navigate to="/auth/verify-email" replace state={{ fromArena: true, from: query ? `/app/arena?${query}` : '/app/arena' }} />
  }

  const ready = Boolean(modelA && modelB && modelA !== modelB && archetypeA && archetypeB && !catalogError && !catalogLoading)
  const canSubmit = ready && !!prompt.trim() && !loading

  async function handleStartBattle(e) {
    e.preventDefault()
    if (!canSubmit) return
    try {
      setLoading(true)
      const created = await battlesApi.create({ question: prompt.trim(), modelA, modelB, archetypeA, archetypeB, context })
      navigate(`/app/arena/${created.battleId}`)
    } catch (err) {
      showToast(err.message || 'Failed to start the debate.', 'error')
    } finally {
      setLoading(false)
    }
  }

  return <div className="studio-workspace">
    <header className="studio-workspace-heading">
      <div className="studio-workspace-mark"><StudioIcon name="arena" size={24} /></div>
      <p className="studio-kicker">New debate</p>
      <h1>What should the models debate?</h1>
      <p>Give two models the same question and see how their answers hold up.</p>
    </header>
    <form onSubmit={handleStartBattle} className="studio-arena-form">
      <div className="studio-composer">
        <label htmlFor="prompt-input" className="studio-sr-only">Debate question</label>
        <textarea ref={promptRef} id="prompt-input" rows={3} placeholder="Ask a question, compare options, or describe a trade-off…" value={prompt}
          onChange={(e) => setPrompt(e.target.value)} required
          onKeyDown={(e) => { if (!e.nativeEvent.isComposing && (e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); if (canSubmit) e.currentTarget.form.requestSubmit() } }} />
        <div className="studio-composer-toolbar">
          <div><StudioIcon name="arena" size={17} /> Two-model debate</div>
          <span className="studio-shortcut">Ctrl / ⌘ + Enter</span>
          <Button type="submit" className="studio-run" loading={loading} disabled={!canSubmit} iconRight={<StudioIcon name="send" size={17} />}>Start debate</Button>
        </div>
      </div>
      <div className="studio-suggestions" aria-label="Sample debate questions">
        {debateExamples.map((entry) => <button key={entry.label} type="button" onClick={() => { setPrompt(entry.question); promptRef.current?.focus() }}>
          <span>{entry.label}</span><StudioIcon name="arrow" size={15}/>
          <span>{entry.question}</span>
        </button>)}
      </div>
      <div className="studio-model-heading"><h2>Models and perspectives</h2><span>Choose two distinct models</span></div>
      {models.some(m => m.id === 'ember') && <p className="studio-catalog-note">
        Free beta · One battle per verified account and four across Sangram every 24 hours.
        Failed attempts count. Your question, context and debate replies go to OpenRouter and its model providers. Avoid sensitive data.
      </p>}
      {catalogLoading && <p className="studio-catalog-note" role="status">Loading models and perspectives…</p>}
      {catalogError && <div className="auth-alert error-alert" role="alert">{catalogError} <button className="studio-retry" type="button" onClick={() => { setCatalogError(''); setCatalogLoading(true); setLoadAttempt((n) => n + 1) }}>Try again</button></div>}
      {!catalogLoading && !catalogError && !ready && <p className="studio-catalog-note" role="status">Two available models and at least one perspective are required. Check your provider configuration.</p>}
      <div className="studio-model-grid">
        <ModelPanel slot="a" models={models} archetypes={archetypes} model={modelA} otherModel={modelB} lens={archetypeA} setModel={setModelA} setLens={setArchetypeA} />
        <ModelPanel slot="b" models={models} archetypes={archetypes} model={modelB} otherModel={modelA} lens={archetypeB} setModel={setModelB} setLens={setArchetypeB} />
      </div>
      <details className="studio-context" open={contextVisible} onToggle={(e) => setContextVisible(e.currentTarget.open)}>
        <summary>Add context <span>Optional</span><StudioIcon name="chevron" size={17}/></summary>
        <label className="studio-sr-only" htmlFor="context-input">Supporting context</label>
        <textarea id="context-input" rows={3} value={context} onChange={(e) => setContext(e.target.value)} placeholder="Share constraints, background, or how you’ll judge the answer." />
      </details>
    </form>
    <p className="studio-arena-footnote">Model output can be wrong. Verify important claims before acting.</p>
  </div>
}
