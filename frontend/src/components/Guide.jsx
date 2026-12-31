import React from 'react'
import { Link } from 'react-router-dom'
import { StudioIcon } from './ArenaStudio'

export function Guide({ tag, title, intro, children, arena = true }) {
  return <article className="sg-guide">
    <header className="sg-lead">
      <span className="sg-eyebrow">{tag}</span>
      <h1>{title}</h1>
      <p>{intro}</p>
    </header>
    {children}
    <div className="sg-end">
      {arena && <Link to="/app/arena/new" className="studio-primary">Start a free battle <StudioIcon name="arrow" /></Link>}
      <Link to="/home" className="studio-secondary">Back to home</Link>
    </div>
  </article>
}
