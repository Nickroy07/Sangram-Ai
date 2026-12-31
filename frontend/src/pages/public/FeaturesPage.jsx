import React from 'react'
import { Guide } from '../../components/Guide'
import { StudioIcon } from '../../components/ArenaStudio'
import { ResearchComparison } from '../../components/Comparison'

const features = [
  ['models', 'Two independent openings', 'Give two models the same question and background. Each takes a position before it sees the other answer.'],
  ['settings', 'Different perspectives', 'Ask one model to focus on evidence and another to look for creative options. Swap their roles before you start.'],
  ['arena', 'Four rounds of debate', 'Read the first arguments, then follow each challenge, rebuttal and final position. You can move between rounds as the debate unfolds.'],
  ['spark', 'One recommendation', 'The first model reviews both sides and writes a final answer. Look for where the models agree and which trade-offs remain.'],
  ['plus', 'Files for either field', 'Import text from a document into your question or context. Review the excerpt and remove private details before sharing it with the models.'],
  ['history', 'Private battle history', 'Sign in to revisit past questions, compare the original arguments with the final answer and copy a recommendation.'],
]

export const FeaturesPage = () => <Guide tag="Features" title="Two answers are just the start."
  intro="Give both models a question, see how they respond to each other and decide which arguments hold up.">
  <div className="sg-grid">
    {features.map(([icon, title, description]) => <section className="sg-card" key={title}>
      <span className="sg-symbol"><StudioIcon name={icon} size={22}/></span>
      <h2>{title}</h2><p>{description}</p>
    </section>)}
  </div>
  <ResearchComparison />
</Guide>
