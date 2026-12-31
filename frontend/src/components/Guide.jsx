import React from 'react'
import { useAuth } from '../context/AuthContext'
import { Link } from 'react-router-dom'
import { StudioIcon } from './ArenaStudio'

export function Guide({ tag, title, intro, children, arena = true }) {
  const { authConfig } = useAuth()
  const paused = (!authConfig.email_delivery || authConfig.email_delivery === 'paused') && !authConfig.free_battles
  return <article className="sg-guide">
    <header className="sg-lead">
      <span className="sg-eyebrow">{tag}</span>
      <h1>{title}</h1>
      <p>{intro}</p>
    </header>
    {children}
    <div className="sg-end">
      {arena && <Link to={paused ? "/home#examples" : "/app/arena/new"} className="studio-primary">{paused ? "Explore examples" : "Start a free battle"} <StudioIcon name="arrow" /></Link>}
      <Link to="/home" className="studio-secondary">Back to home</Link>
    </div>
  </article>
}
