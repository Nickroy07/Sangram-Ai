import React from 'react'

export function BriefSources({brief, onOpen}) {
  return <div className="brief-sources">
    <p className="text-muted">{brief.outcome}</p>
    {brief.dissent && <p><strong>Unresolved concern</strong> {brief.dissent}</p>}
    {!!brief.references.length && <section aria-label="Positions behind the recommendation">
      <h3>Compare the positions</h3>
      {brief.references.map(m => <button type="button" key={m.id} className="brief-source" onClick={() => onOpen(m)}>
        <strong>Round {m.round} · {m.speaker} · {m.modelName}</strong>
        <span>{m.text.length>225 ? m.text.slice(0,222)+'…' : m.text}</span>
      </button>)}
    </section>}
  </div>
}
