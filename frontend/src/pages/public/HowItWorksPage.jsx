import React from 'react'
import { Guide } from '../../components/Guide'

const steps = [
  ['Frame your question', 'Sign in with Google and ask about a decision. Add constraints, examples or an excerpt from a file in the context field.', 'Should our small team build a search engine or use a managed service?'],
  ['Choose two perspectives', 'Pick the order of the models and a perspective for each. Each model will see the same question and context.', 'Ask one to weigh engineering effort and the other to consider long-term flexibility.'],
  ['Follow the four rounds', 'Review the text, confirm you agree to share it with Groq and start the battle. The models make independent opening arguments, challenge each other, respond and give their final positions.', 'Watch whether the cost of maintaining a search index changes either recommendation.'],
  ['Check the recommendation', 'The first model brings the arguments together. Compare its opening with the final answer, check important claims and revisit the exchange in History.', 'Would the recommendation change if the team doubled in size?'],
]

export const HowItWorksPage = () => <Guide tag="The arena" title="How it works"
  intro="Follow one decision from the first question to the final recommendation.">
  <ol className="sg-steps">
    {steps.map(([title, body, example], i) => <li key={title}>
      <span className="sg-number" aria-hidden="true">0{i + 1}</span>
      <div><h2>{title}</h2><p>{body}</p></div>
      <aside><span className="sg-eyebrow">Example</span><p>{example}</p></aside>
    </li>)}
  </ol>
</Guide>
