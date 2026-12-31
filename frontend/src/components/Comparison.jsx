import React, { useState } from 'react'
import { openingComparison } from './comparisonData'

function Bars({ rows, max, unit }) {
  return <div className="sg-bars">
    {rows.map(([label, value], index) => <div key={label} className="sg-bar">
      <div><span>{label}</span><strong>{value}{unit}</strong></div>
      <div aria-hidden="true" className="sg-track"><i style={{width: (100 * value / Math.max(1, max)) + '%'}} data-combined={index === rows.length - 1}/></div>
    </div>)}
  </div>
}

export function ResearchComparison() {
  const [missed, setMissed] = useState(false)
  const results = [['Bard alone', 11], ['ChatGPT alone', 14], ['Two-model debate', 17]]
  return <section className="sg-research" aria-label="Single model and two-model comparison">
    <div>
      <span className="sg-eyebrow">Independent study · GSM8K</span>
      <h2>One model or two?</h2>
      <p>In a small study, ChatGPT and Bard solved three more problems together than the stronger model solved alone.</p>
      <p className="sg-note">Du and colleagues tested just 20 math problems. Sangram uses different models. Its accuracy on these questions is unknown.</p>
      <a className="sg-link" href="https://arxiv.org/pdf/2305.14325#page=9" target="_blank" rel="noopener noreferrer">Read the study · page 9 ↗</a>
    </div>
    <figure>
      <figcaption>Results on 20 math problems</figcaption>
      <div className="sg-metric" role="group" aria-label="Chart metric">
        <button type="button" aria-pressed={!missed} onClick={() => setMissed(false)}>Correct</button>
        <button type="button" aria-pressed={missed} onClick={() => setMissed(true)}>Missed</button>
      </div>
      <div aria-live="polite" aria-atomic="true" data-missed={missed}>
        <span className="aw-sr">{missed ? 'Missed' : 'Correct'} answers</span>
        <Bars rows={results.map(([label,n]) => [label, missed ? 20-n : n])} max={20} unit=" / 20"/>
      </div>
    </figure>
  </section>
}

export function BattleComparison({ battle }) {
  const rows = openingComparison(battle)
  if (!rows) return null
  return <section className="sg-battle-chart" aria-label="Response comparison">
    <h2>How the answer changed</h2>
    <p>Each model wrote its opening independently. Compare those answers with the synthesis after four rounds.</p>
    <Bars rows={rows.map(([label, text]) => [label, Array.from(text.trim()).length])}
      max={Math.max(...rows.map(([,text]) => Array.from(text.trim()).length))} unit=" characters"/>
    <p className="sg-note">These counts show response length. A longer answer may still contain mistakes.</p>
    <details><summary>Read the openings and synthesis</summary>
      {rows.map(([label,text]) => <div key={label}><h3>{label}</h3><p>{text}</p></div>)}
    </details>
  </section>
}
