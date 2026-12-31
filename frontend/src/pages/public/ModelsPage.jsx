import React, { useEffect, useState } from 'react'
import { Link, createSearchParams } from 'react-router-dom'
import { catalogApi } from '../../services/api'
import { Guide } from '../../components/Guide'
import { StudioIcon } from '../../components/ArenaStudio'
import { chooseModel, freePair, initialOrder } from '../app/arenaPolicy'

export const ModelsPage = () => {
  const [models, setModels] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    setError(false)
    catalogApi.models().then(list => {
      if (!Array.isArray(list) || list.some(m => !m?.id || !m.name)) throw new Error('Invalid catalog')
      if (active) setModels(list)
    }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [attempt])
  const available = freePair(models)
  const [pair, setPair] = useState([])
  const order = initialOrder(available, pair)
  return <Guide tag="Live catalog" title="Models" arena={false}
    intro="Choose two models for a free battle. Both write an independent opening. After four rounds, speaker A writes the final recommendation.">
    {error ? <div role="alert">The catalog could not load. <button className="studio-secondary" onClick={() => setAttempt(n => n + 1)}>Retry</button></div>
      : !models ? <p role="status">Loading models…</p> : <>
        <div className="sg-grid sg-models">
          {models.map(model => {
            const pos = order.indexOf(model.id)
            const selectable = available.some(m => m.id === model.id)
            return <section className="sg-card" key={model.id}>
              <div className="sg-model-top"><span className="sg-eyebrow">{model.provider}</span>
                <span className="sg-status" data-ready={selectable}>{selectable ? 'Available' : 'Unavailable'}</span>
              </div>
              <h2>{model.name}</h2><p>{model.desc}</p>
              <code>{model.apiModel || model.modelLabel}</code>
              <div className="sg-slots">
                {['A', 'B'].map((slot, i) => <button type="button" key={slot} aria-pressed={pos === i}
                  aria-label={model.name + ' as speaker ' + slot} disabled={!selectable || order.length !== 2}
                  onClick={() => setPair(chooseModel(order, i, model.id, available))}>
                  {pos === i && <span aria-hidden="true">✓ </span>}Speaker {slot}
                </button>)}
              </div>
            </section>
          })}
        </div>
        {order.length === 2 ? <div className="sg-match">
          <p aria-live="polite">{order.map((id,i) => 'AB'[i] + ' · ' + models.find(m => m.id === id)?.name).join('   /   ')}</p>
          <Link className="studio-primary" to={'/app/arena/new?' + createSearchParams({m1:order[0],m2:order[1]})}>Use this matchup <StudioIcon name="arrow"/></Link>
        </div> : <p role="status">Battles need two available models. Please check again later.</p>}
      </>}
  </Guide>
}
