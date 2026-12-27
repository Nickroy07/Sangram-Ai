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
    question: 'When should a startup split into microservices?',
    a: 'A modular monolith keeps deployments and data transactions simple.',
    b: 'A separate service lets a team release without coordinating every deployment.',
    cases: [
      {
        label: 'One team',
        context: 'One engineering team owns the whole product and can deploy together.',
        result: 'Start with a modular monolith.',
        reason: 'One shared release schedule keeps the cost of running separate services higher than the benefit.',
        priority: 'a',
      },
      {
        label: 'Independent teams',
        context: 'Two teams own separate product domains, need independent releases, and can operate their own services.',
        result: 'Extract one independently deployed service.',
        reason: 'An independent release schedule justifies separating that domain. Keep the rest together.',
        priority: 'b',
      },
    ],
  },
  {
    label: 'Product',
    question: 'Should a new tool launch with a free plan?',
    a: 'A free plan gives people time to see the value before they commit.',
    b: 'An uncapped free tier can rack up costs before anyone pays.',
    cases: [
      {
        label: 'Low cost per use',
        context: 'Serving each free user is inexpensive and an activation event can be measured.',
        result: 'Test a capped free plan.',
        reason: 'Users can finish a meaningful task, and the cap limits ongoing cost.',
        priority: 'a',
      },
      {
        label: 'High cost per use',
        context: 'Each completed task uses expensive inference. The team needs to validate willingness to pay early.',
        result: 'Offer a trial with a fixed usage allowance.',
        reason: 'A fixed allowance puts a ceiling on trial cost while users decide whether to pay.',
        priority: 'b',
      },
    ],
  },
  {
    label: 'Research',
    question: 'Is agreement between AI models enough to trust an answer?',
    a: 'Agreement can help prioritize promising leads when models reason independently.',
    b: 'Models can share training data and repeat the same unverified claim.',
    cases: [
      {
        label: 'Exploratory draft',
        context: 'This is an early brainstorm. No important decision will rely on the draft.',
        result: 'Use agreement to shortlist ideas.',
        reason: 'For a reversible brainstorm, a rough signal can save time. Treat factual claims as unverified.',
        priority: 'a',
      },
      {
        label: 'Research brief',
        context: 'A research team will publish its findings after checking the evidence.',
        result: 'Verify the key claims before deciding.',
        reason: 'Published work needs traceable sources even when the models agree.',
        priority: 'b',
      },
      {
        label: 'Consequential decision',
        context: 'A consequential decision depends on factual accuracy. Primary sources are available.',
        result: 'Verify the key claims before deciding.',
        reason: 'An error can survive both models. Check the decisive claims against independent evidence.',
        priority: 'b',
      },
    ],
  },
]

function DebateMotion({ id, priority }) {
  const a = 'M154 0 C154 39 312 31 312 64'
  const b = 'M470 0 C470 39 312 31 312 64'
  return (
    <svg className="studio-motion studio-decision-motion" data-priority={priority} viewBox="0 0 624 70" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id={id}><stop stopColor="white"/><stop offset="1" stopColor={priority === 'a' ? '#a6a8ff' : '#f3bda8'}/></radialGradient>
      </defs>
      <path className="studio-decision-track studio-decision-a" pathLength="1" d={a}/>
      <path className="studio-decision-track studio-decision-b" pathLength="1" d={b}/>
      <path className="studio-decision-signal" pathLength="1" d={priority === 'a' ? a : b}/>
      <circle cx="312" cy="64" r="4" fill={`url(#${id})`} className="studio-motion-node"/>
    </svg>
  )
}

// The public home supplies its handoff. Preview controls work without a router.
export function ArenaStudio({ interactive = true, Action }) {
  const [index, setIndex] = useState(0)
  const [caseIndex, setCaseIndex] = useState(0)
  const id = useId()
  const example = debateExamples[index]
  const scenario = example.cases[caseIndex]
  const discloseInBar = interactive && !Action
  const disclosure = 'Illustrative, not live model output'

  return (
    <section className={`studio-demo studio-decision ${interactive ? 'studio-decision-interactive' : ''}`} aria-label="Illustrative debate">
      <div className="studio-demo-bar">
        <span className="studio-window-dots" aria-hidden="true"><i /><i /><i /></span>
        <span className="studio-demo-title">Decision Lab</span>
        <span className="studio-demo-label">Example</span>
        {discloseInBar && <span className="studio-demo-disclosure">{disclosure}</span>}
      </div>
      {interactive && <div className="studio-demo-controls" role="group" aria-label="Choose a sample debate">
        {debateExamples.map((item, i) => <button key={item.label} type="button" aria-pressed={i === index} onClick={() => {
          if (i !== index) { setIndex(i); setCaseIndex(0) }
        }}>{item.label}</button>)}
      </div>}
      <div className="studio-demo-body">
        <p className="studio-demo-question">{example.question}</p>
        {interactive && <div className="studio-case-controls" role="group" aria-label="Change the assumption">
          <span className="studio-case-label">Change the assumption</span>
          <div className="studio-case-options">
            {example.cases.map((item, i) => <button key={item.label} type="button" aria-pressed={i === caseIndex} onClick={() => setCaseIndex(i)}>{item.label}</button>)}
          </div>
        </div>}
        <div className="studio-demo-scene" data-testid="studio-example" data-priority={scenario.priority}>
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
          <DebateMotion key={`${index}-${caseIndex}`} id={id} priority={scenario.priority} />
          <div className="studio-demo-synthesis studio-decision-result" role={interactive ? 'status' : undefined} aria-atomic={interactive || undefined}>
            <StudioIcon name="spark" size={19}/>
            <div key={`${index}-${caseIndex}`} className="studio-decision-result-copy">
              <span>Synthesis · {scenario.label}</span>
              <strong>{scenario.result}</strong>
              <p>{scenario.reason}</p>
            </div>
          </div>
        </div>
        {interactive && <details style={{padding:'1rem',overflowWrap:'anywhere'}}>
          <summary style={{cursor:'pointer'}}>Compare assumptions</summary>
          {example.cases.map(item => <section key={item.label} style={{marginTop:'1rem'}}>
            <strong>{item.label} · {item===scenario?'Selected':item.result===scenario.result?'Same recommendation':'Different recommendation'}</strong>
            <p>{item.context}</p><p>{item.result} {item.reason}</p>
          </section>)}
        </details>}
        {!discloseInBar && <div className="studio-demo-footer">
          <span>{disclosure}</span>
          {Action && <Action example={example} scenario={scenario} />}
        </div>}
      </div>
    </section>
  )
}
