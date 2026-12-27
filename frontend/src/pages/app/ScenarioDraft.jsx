import React, {useState} from 'react'

export function ScenarioDraft({question, original}) {
  const [change,setChange]=useState('')
  const [answer,setAnswer]=useState('')
  return <details className="brief-sources" style={{maxWidth:'76ch',marginInline:'auto'}}>
    <summary style={{cursor:'pointer'}}>Try another assumption</summary>
    <p>Private scratchpad. Nothing is submitted or saved. Leaving this debate clears your draft.</p>
    <p><strong>Original question</strong> {question}</p>
    <p><strong>Original recommendation</strong> {original}</p>
    <label>What would change?
      <textarea className="clean-input" maxLength={2000} value={change} onChange={e=>setChange(e.target.value)} />
    </label>
    <label>Your alternative recommendation
      <textarea className="clean-input" maxLength={4000} value={answer} onChange={e=>setAnswer(e.target.value)} />
    </label>
    <p role="status">{change.trim() && answer.trim() ?
      (answer.trim()===original.trim()?'The wording is unchanged.':'Your alternative has different wording.') :
      'Edit both fields to compare.'}</p>
    <button type="button" className="studio-secondary" onClick={()=>{setChange('');setAnswer('')}}>Clear draft</button>
  </details>
}
