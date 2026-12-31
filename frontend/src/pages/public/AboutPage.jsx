import React from 'react'
import { Guide } from '../../components/Guide'
import { StudioIcon } from '../../components/ArenaStudio'

export const AboutPage = () => <Guide tag="About" title="About Sangram AI"
  intro="We built Sangram AI for the moment when two convincing answers point in different directions.">
  <div className="sg-about">
    <div>
      <section><h2>Why put models in a debate?</h2>
        <p>A single answer can leave an assumption unspoken. A recommendation to build software in-house, for example, might depend on having an engineer available to maintain it.</p>
        <p>In Sangram AI, another model can question that assumption. You can see which arguments changed and which ones survived the exchange.</p>
      </section>
      <section><h2>What you can check</h2>
        <p>Each battle keeps the opening responses, the challenges and the final recommendation together. You can go back to the exact round where an idea changed.</p>
        <p>Models can agree and still be wrong. Check the evidence behind important decisions, especially when the answer depends on facts that change over time.</p>
      </section>
    </div>
    <aside className="sg-card">
      <span className="sg-eyebrow">Founder</span>
      <h2>Nikhil Mahale</h2>
      <p>Founder &amp; CEO<br/>Pune, India</p>
      <a className="sg-link" href="/nikhil-mahale.html">View profile <StudioIcon name="arrow" size={16}/></a>
      <a className="sg-link sg-social" href="https://www.linkedin.com/in/nikhil-chandrakant-mahale-189168307/" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
    </aside>
  </div>
</Guide>
