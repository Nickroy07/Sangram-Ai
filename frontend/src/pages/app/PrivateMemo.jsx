import React, {useState} from 'react'
import {memoDocument} from './memoDocument'

export function PrivateMemo({question,brief}) {
  const [selected,setSelected]=useState({answer:true})
  const [reviewed,setReviewed]=useState(false)
  const values={question,answer:brief.answer,dissent:brief.dissent}
  const html=memoDocument(values,selected)
  const download=()=>{
    if(!html || !reviewed) return
    const href=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}))
    const link=document.createElement('a')
    link.href=href
    link.download='decision-memo.html'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(()=>URL.revokeObjectURL(href),60000)
  }
  return <details className="brief-sources" style={{maxWidth:'76ch',marginInline:'auto'}}>
    <summary style={{cursor:'pointer'}}>Export a private memo</summary>
    <p>Select what to include. Review each passage for personal details before sharing.</p>
    {[['question','Question'],['answer','Recommendation'],['dissent','Unresolved concern']].map(([key,label])=>
      values[key] && <label key={key} style={{display:'block'}}><input type="checkbox" checked={!!selected[key]}
        onChange={e=>{setSelected({...selected,[key]:e.target.checked}); setReviewed(false)}}/> {label}</label>)}
    {html ? <iframe sandbox="" title="Private memo preview" srcDoc={html} style={{width:'100%',height:320,border:0,marginBlock:'1rem'}}/> : <p>Select a section to preview.</p>}
    <label style={{display:'block'}}><input type="checkbox" disabled={!html} checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I reviewed the selected text.</label>
    <button type="button" className="studio-secondary" onClick={download} disabled={!html||!reviewed}>Download HTML memo</button>
    <p>Open the file in a browser to print or save as PDF. Nothing is sent automatically.</p>
  </details>
}
