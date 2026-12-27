import React, {useEffect, useState} from 'react'
import {savedApi} from '../../services/api'
import {allPages} from './libraryPages.js'
import {todayIn, readEntry} from './journalDate'

function Entry({item}) {
  const [entry,setEntry] = useState(()=>readEntry(item.notes))
  const [editing,setEditing] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [now,setNow] = useState(()=>new Date())
  useEffect(()=>{
    const timer=setInterval(()=>setNow(new Date()),60000)
    return ()=>clearInterval(timer)
  },[])
  const change = async event => {
    event.preventDefault()
    if(busy) return
    const form = event.currentTarget
    const remove = form.tagName === 'BUTTON'
    if(remove && !window.confirm('Remove this journal entry? The saved answer will remain.')) return
    const data=remove ? null : {...Object.fromEntries(new FormData(form)),zone:entry?.zone || Intl.DateTimeFormat().resolvedOptions().timeZone}
    setBusy(true)
    setError('')
    try {
      const result=await savedApi.journal(item.id,data)
      setEntry(result.entry)
      setEditing(false)
    } catch { setError('The journal could not be updated. Your saved answer is unchanged.') }
    finally { setBusy(false) }
  }
  if(item.notes && !entry && !item.notes.startsWith('journal-v1:')) return <p>Existing notes kept for {item.question}</p>
  return <article className="mt-6" style={{overflowWrap:'anywhere'}}>
    <h3>{item.question}</h3>
    {entry && <>
      <p>{entry.decision}</p>
      <p className="text-muted">{todayIn(entry.zone,now)>=entry.review?'Review due':'Review scheduled'} · {entry.review} · {entry.zone}</p>
      <p>{entry.outcome || 'No outcome recorded yet.'}</p>
    </>}
    {editing ? <form onSubmit={change}>
      <label>Decision<input className="clean-input" name="decision" required maxLength={300} defaultValue={entry?.decision||''}/></label>
      <label>Review date<input className="clean-input" type="date" name="review" required defaultValue={entry?.review||''}/></label>
      <label>Observed outcome<textarea className="clean-input" name="outcome" maxLength={800} defaultValue={entry?.outcome||''}/></label>
      <button className="studio-primary" disabled={busy}>Save decision</button>
      <button className="studio-secondary" type="button" disabled={busy} onClick={()=>setEditing(false)}>Cancel</button>
    </form> : <>
      <button type="button" className="studio-secondary" disabled={busy} onClick={()=>setEditing(true)}>{entry?'Edit decision':'Record decision'}</button>
      {entry && <button type="button" className="studio-secondary" disabled={busy} onClick={change}>Remove entry</button>}
    </>}
    {error && <p role="alert">{error}</p>}
  </article>
}

export function Journal() {
  const [rows,setRows] = useState(null)
  const [error,setError] = useState(false)
  useEffect(()=>{
    let alive=true
    allPages(savedApi.page,()=>alive).then(data=>{if(alive)setRows(data)}).catch(()=>{if(alive)setError(true)})
    return ()=>{alive=false}
  },[])
  return <section className="clean-card-box mt-6">
    <h2 className="box-title">Decision journal</h2>
    <p className="text-muted">Keep one private decision per saved answer. Review dates appear here only. Removing a saved answer also removes its journal entry.</p>
    {error ? <p role="alert">Journal unavailable.</p> : !rows ? <p role="status">Loading journal…</p> : rows.length ?
      rows.map(item=><Entry key={item.id} item={item}/>) : <p>Save a recommendation to record your first decision.</p>}
  </section>
}
