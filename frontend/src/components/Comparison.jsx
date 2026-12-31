import React from 'react'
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
  return <section className="sg-research" aria-label="Single model and two-model comparison">
    <div>
      <span className="sg-eyebrow">Research · 20 math problems</span>
      <h2>One model or two?</h2>
      <p>In a small study, ChatGPT and Bard solved three more problems together than the stronger model solved alone.</p>
      <p className="sg-note">Du et al. tested these models on 20 GSM8K questions. Results may differ for Sangram’s models and other tasks.</p>
      <a className="sg-link" href="https://arxiv.org/pdf/2305.14325#page=9" target="_blank" rel="noopener noreferrer">Read the study · page 9 ↗</a>
    </div>
    <figure>
      <figcaption>Correct answers out of 20</figcaption>
      <Bars rows={[[ 'Bard alone', 11 ], [ 'ChatGPT alone', 14 ], [ 'Two-model debate', 17 ]]} max={20} unit=" / 20"/>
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
