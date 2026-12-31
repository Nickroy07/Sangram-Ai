import React, { useEffect, useState } from 'react'
import { Link, createSearchParams } from 'react-router-dom'
import { catalogApi } from '../../services/api'
import { Guide } from '../../components/Guide'
import { StudioIcon } from '../../components/ArenaStudio'

export const ModelsPage = () => {
  const [models, setModels] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    setError(false)
    catalogApi.models().then(list => {
      if (active) setModels(list)
    }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [attempt])
  const available = models?.filter(m => m.is_available) || []
  const [pair, setPair] = useState([])
  const order = pair.length === 2 && pair.every(id => available.some(m => m.id === id))
    ? pair : available.slice(0, 2).map(m => m.id)
  return <Guide tag="Live catalog" title="Models" arena={false}
    intro="Choose who goes first. Both models write an independent opening, then the first model also prepares the final recommendation.">
    {error ? <div role="alert">The catalog could not load. <button className="studio-secondary" onClick={() => setAttempt(n => n + 1)}>Retry</button></div>
      : !models ? <p role="status">Loading models…</p> : <>
        <div className="sg-grid sg-models">
          {models.map(model => {
            const pos = order.indexOf(model.id)
            return <section className="sg-card" key={model.id}>
              <div className="sg-model-top"><span className="sg-eyebrow">{model.provider}</span>
                <span className="sg-status" data-ready={model.is_available}>{model.is_available ? 'Available' : 'Unavailable'}</span>
              </div>
              <h2>{model.name}</h2><p>{model.desc}</p>
              <code>{model.apiModel || model.modelLabel}</code>
              <button type="button" className="studio-secondary" aria-pressed={pos === 0} disabled={!model.is_available || pos === 0}
                onClick={() => setPair([model.id, ...order.filter(id => id !== model.id)].slice(0, 2))}>
                {pos === 0 ? 'First speaker & editor' : pos === 1 ? 'Make first speaker' : 'Select model'}
              </button>
            </section>
          })}
        </div>
        {order.length === 2 ? <div className="sg-match">
          <p aria-live="polite">{order.map(id => models.find(m => m.id === id)?.name).join(' vs ')}</p>
          <Link className="studio-primary" to={'/app/arena/new?' + createSearchParams({m1:order[0],m2:order[1]})}>Use this matchup <StudioIcon name="arrow"/></Link>
        </div> : <p role="status">Battles need two available models. Please check again later.</p>}
      </>}
  </Guide>
}
