import React, { useState } from 'react'
import { StudioIcon, debateExamples } from '../../components/ArenaStudio'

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

export function PromptSuggestions({ onPick }) {
  const [expanded, setExpanded] = useState(false)
  const [category, setCategory] = useState('Engineering')

  return <div className="aw-prompts">
    <div className="aw-examples" role="group" aria-label="Sample debate questions">
      {expanded ? <strong>Pick a question</strong> : debateExamples.map(({label, question}) =>
        <button key={label} type="button" onClick={() => onPick(question)}>{label}</button>
      )}
      <button type="button" aria-expanded={expanded} aria-controls="aw-ideas"
        onClick={() => setExpanded(!expanded)}>
        <StudioIcon name={expanded ? 'chevron' : 'spark'} size={15}/> {expanded ? 'Quick picks' : 'More ideas'}
      </button>
    </div>
    <div id="aw-ideas" hidden={!expanded}>
      <div role="group" aria-label="Prompt category" className="aw-categories">
        {Object.keys(promptSuggestions).map(name =>
          <button key={name} type="button" aria-pressed={name === category}
            onClick={() => setCategory(name)}>{name}</button>
        )}
      </div>
      <div className="aw-suggestions" role="group" aria-label={category + ' questions'}>
        {promptSuggestions[category].map(({title, question}) =>
          <button key={title} type="button" onClick={() => onPick(question)}>
            <strong>{title} <StudioIcon name="arrow" size={15}/></strong>
            <span>{question}</span>
          </button>
        )}
      </div>
    </div>
  </div>
}
