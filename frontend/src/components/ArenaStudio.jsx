import React, { useId, useState } from 'react'

const paths = {
  arena: <><path d="m4 7 5 5-5 5M20 7l-5 5 5 5"/><path d="M9 12h6"/></>,
  dashboard: <><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></>,
  history: <><path d="M4 12a8 8 0 1 1 3 6M4 7v5h5M12 8v5l3 2"/></>,
  saved: <path d="M6 5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v15l-6-4-6 4z"/>,
  models: <><path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/></>,
  usage: <path d="M4 4v16h16M8 16v-4m4 4V8m4 8v-6"/>,
  billing: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h3"/></>,
  settings: <><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="var(--studio-panel,#171925)"/><circle cx="15" cy="17" r="2" fill="var(--studio-panel,#171925)"/></>,
  war: <path d="m13 2-8 12h7l-1 8 8-12h-7l1-8Z"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  send: <path d="M12 19V5m-6 6 6-6 6 6"/>,
  chevron: <path d="m7 10 5 5 5-5"/>,
  spark: <path d="M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z"/>,
}

export function StudioIcon({ name, size = 18 }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

export const debateExamples = [
  {
    label: 'Engineering',
    question: 'Should a small team start with microservices?',
    a: 'Separate services make isolated deployments easier as teams grow.',
    b: 'A small team would take on network failures and more infrastructure before it needs either.',
    result: 'Start with a modular monolith. Split out a service once there is a specific scaling or ownership need.',
  },
  {
    label: 'Product',
    question: 'Should a new tool launch with a free plan?',
    a: 'A free plan reduces friction and lets users discover value before paying.',
    b: 'An unlimited free tier can hide weak willingness to pay and make support costs harder to manage.',
    result: 'Offer a limited free tier with one complete workflow, then measure activation and paid conversion.',
  },
  {
    label: 'Research',
    question: 'Is agreement between AI models enough to trust an answer?',
    a: 'Agreement can be a useful signal when models reach it independently.',
    b: 'Models can share the same blind spots or repeat the same unsupported claim.',
    result: 'Use agreement to prioritize checks. Verify consequential claims against independent evidence.',
  },
]

function DebateMotion({ id }) {
  return (
    <svg className="studio-motion" viewBox="0 0 624 70" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="1">
          <stop stopColor="#a6a8ff"/><stop offset="1" stopColor="#f3bda8"/>
        </linearGradient>
      </defs>
      <path className="studio-motion-path studio-motion-a" pathLength="1" d="M154 0 C154 37 312 29 312 64"/>
      <path className="studio-motion-path studio-motion-b" pathLength="1" d="M470 0 C470 37 312 29 312 64"/>
      <circle cx="312" cy="64" r="4" fill={`url(#${id})`} className="studio-motion-node"/>
    </svg>
  )
}

export function ArenaStudio({ interactive = true }) {
  const [index, setIndex] = useState(0)
  const id = useId()
  const example = debateExamples[index]

  return (
    <section className="studio-demo" aria-label="Illustrative debate">
      <div className="studio-demo-bar">
        <span className="studio-window-dots" aria-hidden="true"><i /><i /><i /></span>
        <span className="studio-demo-title">Arena preview</span>
        <span className="studio-demo-label">Example</span>
      </div>
      {interactive && <div className="studio-demo-controls" role="group" aria-label="Choose a sample debate">
        {debateExamples.map((item, i) => <button key={item.label} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}>{item.label}</button>)}
      </div>}
      <div className="studio-demo-body" aria-live={interactive ? 'polite' : undefined}>
        <div className="studio-demo-scene" key={index} data-testid="studio-example">
          <p className="studio-demo-question">{example.question}</p>
          <div className="studio-perspectives">
            <div className="studio-perspective studio-perspective-a">
              <span><i />Model A / Initial view</span>
              <p>{example.a}</p>
            </div>
            <div className="studio-perspective studio-perspective-b">
              <span><i />Model B / Counterpoint</span>
              <p>{example.b}</p>
            </div>
          </div>
          <DebateMotion id={id} />
          <div className="studio-demo-synthesis"><StudioIcon name="spark" size={19}/><div><span>Synthesis</span><p>{example.result}</p></div></div>
        </div>
      </div>
    </section>
  )
}
