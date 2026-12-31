import React, { useEffect, useState } from 'react'
import { catalogApi } from '../../services/api'
import { StudioIcon } from '../../components/ArenaStudio'
import { freePair, initialOrder, chooseModel } from './arenaPolicy'

export function useArenaChoices(preferences, search) {
  const [catalog, setCatalog] = useState({ loading: true, models: [], lenses: [] })
  const [attempt, setAttempt] = useState(0)
  const [order, setOrder] = useState([])
  const [perspectives, setPerspectives] = useState([])
  useEffect(() => {
    let active = true
    Promise.all([catalogApi.models(), catalogApi.archetypes()]).then(([list, archetypes]) => {
      if (!active) return
      const models = freePair(list)
      const lenses = Array.isArray(archetypes) ? archetypes.filter(lens => lens?.id && lens.name) : []
      const draft = [search?.get('m1'), search?.get('m2')]
      setOrder(initialOrder(models, draft, preferences?.default_models))
      const pick = (...ids) => ids.find(id => lenses.some(l => l.id === id))
      const first = pick(search?.get('a1'), search?.get('archetypeA'), preferences?.default_archetype, lenses[0]?.id)
      const second = pick(search?.get('a2'), search?.get('archetypeB'), lenses.find(l => l.id !== first)?.id, first)
      setPerspectives([first, second])
      const paused = Array.isArray(list) && list.length > 0 &&
        list.every(m => m?.is_available === false && m.desc === 'Live debates are paused pending provider approval.')
      setCatalog({ models, lenses, paused, loading: false })
    }).catch(() => {
      if (active) setCatalog({ loading: false, error: true, models: [], lenses: [] })
    })
    return () => { active = false }
  }, [attempt, preferences, search])

  const ready = !catalog.loading && catalog.models.length >= 2 && order.length === 2 &&
    order[0] !== order[1] && order.every(id => catalog.models.some(m => m.id === id)) &&
    perspectives.length === 2 && perspectives.every(id => catalog.lenses.some(l => l.id === id))

  return {
    ...catalog, order, perspectives, ready,
    choose: (slot, id) => setOrder(previous => chooseModel(previous, slot, id, catalog.models)),
    setLens: (slot, id) => setPerspectives(old => old.map((value, i) => i === slot ? id : value)),
    retry: () => {
      setCatalog({ loading: true, models: [], lenses: [] })
      setAttempt(n => n + 1)
    }
  }
}

export function ModelChoices({ choices, withLenses = true }) {
  const { order, models, lenses, perspectives, choose, setLens, ready, retry, loading, error } = choices
  if (loading) return <p className="aw-status" role="status">Loading free models and perspectives…</p>
  if (choices.paused) return <p className="aw-status" role="status">
    Live debates are paused pending provider approval. You can still review your history and saved answers.
  </p>
  if (!ready) return <div className="aw-status" role="status">
    {error ? 'Could not load the catalog.' : 'Live battles need two available models and their perspectives.'}
    <button type="button" onClick={retry}>Retry catalog</button>
  </div>
  return <div className="aw-models">
    {['A','B'].map((letter, i) => <div key={letter} className="aw-model">
      {withLenses && <div className="aw-model-heading">
        <strong>Model {letter}</strong>
        <span id={'model-role-' + letter}>{i === 0 ? 'Opens the debate' : 'Challenges the case'}</span>
      </div>}
      <label className="aw-select">
        {!withLenses && <span className="aw-letter" aria-hidden="true">{letter}</span>}
        <span className="aw-sr">Model {letter}</span>
        <select id={'debate-model-' + letter.toLowerCase()} value={order[i]}
          aria-describedby={withLenses ? 'model-role-' + letter : undefined}
          onChange={e => choose(i, e.target.value)}>
          {models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <StudioIcon name="chevron" size={16}/>
      </label>
      {withLenses && <label className="aw-select aw-lens">
        <span className="aw-lens-label" aria-hidden="true">Perspective</span>
        <span className="aw-sr">Perspective {letter}</span>
        <select id={'debate-lens-' + letter.toLowerCase()} value={perspectives[i]}
          onChange={e => setLens(i, e.target.value)}>
          {lenses.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <StudioIcon name="chevron" size={14}/>
      </label>}
    </div>)}
    <button className="aw-swap" aria-label="Swap model order" title="Swap model order" type="button"
      onClick={() => {
        choose(0, order[1])
        if (withLenses) {
          setLens(0, perspectives[1])
          setLens(1, perspectives[0])
        }
      }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 8h17l-4-4M21 16H4l4 4"/>
      </svg>
    </button>
  </div>
}
