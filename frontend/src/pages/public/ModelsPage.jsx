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
      if (active) setModels(list)
    }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [attempt])
  const available = models?.some(m => m.provider === 'Groq') ? freePair(models) : models?.filter(m => m.is_available) || []
  const [pair, setPair] = useState([])
  const order = initialOrder(available, pair)
  return <Guide tag="Live catalog" title="Models" arena={false}
    intro="Choose two models for a free battle. Both write an independent opening. After four rounds, speaker A writes the final recommendation.">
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
              <div className="sg-slots">
                {['A', 'B'].map((slot, i) => <button type="button" key={slot} aria-pressed={pos === i}
                  aria-label={model.name + ' as speaker ' + slot} disabled={!model.is_available || order.length !== 2}
                  onClick={() => setPair(chooseModel(order, i, model.id, available))}>
                  {pos === i && <span aria-hidden="true">✓ </span>}Speaker {slot}
                </button>)}
              </div>
            </section>
          })}
        </div>
        {order.length === 2 ? <div className="sg-match">
          <p aria-live="polite">{order.map(id => models.find(m => m.id === id)?.name).join(' vs ')}</p>
          <Link className="studio-primary" to={'/app/arena/new?' + createSearchParams({m1:order[0],m2:order[1]})}>Use this matchup <StudioIcon name="arrow"/></Link>
        </div> : <p role="status">Battles need two available models. Please check again later.</p>}
      </>}
    <section className="sg-card">
      <span className="sg-eyebrow">On this device · Optional download</span>
      <h2>Keep debating without using cloud slots</h2>
      <p>Choose SmolLM2 135M, SmolLM2 360M or Qwen2.5 0.5B. DeepSeek R1 Distill Qwen 1.5B also works on compatible WebGPU devices with half precision. These smaller models can miss details.</p>
      <p>Your browser downloads the pair from Hugging Face after you agree. Allow about 0.4–1.9 GB of data and storage, plus working memory. Answers stay in your tab.</p>
      <Link className="studio-primary" to="/app/arena/new?mode=device">Choose local models <StudioIcon name="arrow"/></Link>
    </section>
  </Guide>
}
