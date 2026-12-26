import React, { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { Logo } from '../../components/common/Logo'
import { StudioIcon } from '../../components/ArenaStudio'
import { userApi } from '../../services/api'
import { DemoNotice, ModelChoices, useArenaChoices } from '../app/ArenaControls'
import { workspaceReturnFromState, workspaceStep } from '../../utils/workspaceReturn'

const roles = ['Software Engineer / Architect', 'AI Researcher / Data Scientist',
  'Product Manager / Strategist', 'Technical Leader / Founder', 'Student / Researcher']
const steps = ['Your role', 'Model order', 'Perspective']

export function OnboardingPage() {
  const { user, loading, setUser } = useAuth()
  const intent = workspaceReturnFromState(useLocation().state)
  if (loading) return <p className="aw-wait" role="status">Loading your profile…</p>
  if (!user || user.email_verified !== true || user.onboarding_completed === true) {
    const next = workspaceStep(user, intent)
    return <Navigate replace to={next.to} state={next.state}/>
  }
  return <Setup user={user} setUser={setUser} intent={intent}/>
}

function Setup({ user, setUser, intent }) {
  const navigate = useNavigate()
  const choices = useArenaChoices(user.preferences)
  const [step, setStep] = useState(0)
  const justVerified = useLocation().state?.justVerified
  const [role, setRole] = useState(user.occupation || roles[0])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false)
  const heading = useRef(null)
  const occupations = roles.includes(role) ? roles : [role, ...roles]

  useEffect(() => { heading.current?.focus() }, [step])

  async function advance(event) {
    event.preventDefault()
    if (submitting.current) return
    if (step < 2) {
      setStep(step + 1)
      return
    }
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      const updated = await userApi.completeOnboarding({
        occupation: role,
        models: choices.ready ? choices.order : user.preferences?.default_models || [],
        archetype: choices.perspectives[0] || user.preferences?.default_archetype || null
      })
      setUser(updated)
      const next = workspaceStep(updated, intent)
      navigate(next.to, { replace: true, state: next.state })
    } catch {
      setError('Could not save your preferences. Try again.')
      submitting.current = false
      setSaving(false)
    }
  }

  return <main className="aw-setup">
    <div className="aw-setup-top"><Logo href="/home" size={36}/><DemoNotice/></div>
    <form onSubmit={advance}>
      <div className="aw-progress" aria-label="Setup progress">
        {steps.map((name, i) => <span key={name} aria-current={i === step ? 'step' : undefined}
          className={i <= step ? 'aw-done' : ''}>{name}</span>)}
      </div>
      {step === 0 && justVerified && <p role="status">Email verified successfully.</p>}
      <p className="aw-step">Step {step + 1} of 3</p>
      <h1 tabIndex={-1} ref={heading}>{['What best describes you?', 'Which model goes first?', 'Choose a perspective'][step]}</h1>
      <p className="aw-intro">{[
        'Choose the closest match. You can change it later.',
        'Choose either model to swap their order in the Arena.',
        'Set the default approach for Model A. You can adjust it before each battle.'
      ][step]}</p>
      <fieldset disabled={saving}>
        <legend className="aw-sr">{steps[step]}</legend>
        {step === 1 ? <ModelChoices choices={choices} withLenses={false}/> :
          (step === 0 ? occupations.map(name => ({id: name, name})) : choices.lenses).map(item =>
            <label key={item.id} className="aw-radio">
              <input type="radio" name={steps[step]} value={item.id}
                checked={(step === 0 ? role : choices.perspectives[0]) === item.id}
                onChange={() => step === 0 ? setRole(item.id) : choices.setLens(0, item.id)}/>
              <span>{item.name}{(item.description || item.tag) && <small>{item.description || item.tag}</small>}</span>
            </label>)}
        {step === 2 && !choices.lenses.length && <ModelChoices choices={choices}/>}
        {step > 0 && !choices.loading && !choices.ready &&
          <p className="aw-intro">You can finish setup now and retry the free pair in the Arena.</p>}
      </fieldset>
      {error && <p className="aw-warning" role="alert">{error}</p>}
      <div className="aw-actions">
        {step > 0 && <button type="button" disabled={saving} onClick={() => { setStep(step - 1); setError('') }}>Back</button>}
        <button className="aw-primary" disabled={saving || (step > 0 && choices.loading)} type="submit">
          {saving ? 'Saving…' : step === 2 ? 'Enter Arena' : 'Continue'} <StudioIcon name="arrow"/>
        </button>
      </div>
    </form>
  </main>
}
