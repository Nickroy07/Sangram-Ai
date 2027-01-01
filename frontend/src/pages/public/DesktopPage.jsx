import React, { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { GoogleSignInButton } from '../../components/common/GoogleSignInButton'
import { useAuth } from '../../context/AuthContext'
import { apiRequest } from '../../services/apiClient'
import { Guide } from '../../components/Guide'
import './desktopPage.css'

export function DesktopPage(){
  return <div className="desktop-release">
    <header>
      <div className="desktop-tag"><img height="38" width="38" alt="" src="/favicon.png"/> WINDOWS x64 · 1.0.0</div>
      <h1>One workspace.<br/><em>Two perspectives.</em></h1>
      <p>Sangram AI Desktop · Founder’s Edition</p>
      <p>Explore two sides of a decision, follow the debate and revisit the synthesis from a private desktop workspace.</p>
      <strong>Testing preview · Public download pending</strong>
      <small>This build is unsigned. Public distribution requires signing and release approval.</small>
    </header>
    <section>
      <h2>What’s in 1.0.0</h2>
      <ol>
        <li><b>01</b><div><h3>Chat & Arena</h3><p>Try clearly labeled scripted examples. Follow the four stages, stop a demo and compare both opening views with the synthesis.</p></div></li>
        <li><b>02</b><div><h3>Local projects</h3><p>Browse an approved folder, inspect code or diffs and select individual files as context. The preview never uploads project files.</p></div></li>
        <li><b>03</b><div><h3>Private history</h3><p>Search encrypted local conversations and export your work as Markdown or text.</p></div></li>
      </ol>
    </section>
    <section><h2>Before you install</h2>
      <h3>System requirements</h3>
      <p>Windows 10 or 11, x64. Allow 1 GB of free space for setup and local data. No terminal, Python, Node.js or personal API key is required.</p>
      <h3>Access & pricing</h3>
      <p>Installation is separate from paid access. Account linking needs an internet connection and the desktop service. Cloud generation and purchases are on hold. The preview does not run offline AI. Pricing and renewal terms are pending approval.</p>
    </section>
  </div>
}

export function DesktopConnect(){
  const {user, loading}=useAuth()
  const id=useLocation().hash.slice(1)
  const [code,setCode]=useState('')
  const [state,setState]=useState('')
  const valid=/^[0-9a-f]{32}$/.test(id)
  async function approve(event){
    event.preventDefault()
    if(!valid||!user||!/^[0-9A-F]{8}$/.test(code)||state==='busy')return
    setState('busy')
    try{
      const result=await apiRequest('/api/desktop/approve',{method:'POST',body:JSON.stringify({id,code,allowFreeBattles:true})})
      setState(result?.approved===true?'done':'error')
    }catch{setState('error')}
  }
  return <Guide tag="Desktop sign-in" title="Connect your PC" arena={false}
    intro="Only continue if you started sign-in on your own PC. Enter the 8-character code shown in your desktop window. Never use a code sent by someone else.">
    {!valid?<p>Start a new request in Sangram AI Desktop.</p>:loading?<p>Checking your session…</p>:
      !user?<GoogleSignInButton autoRedirect={false}/>:state==='done'?
        <p role="status">Approved. Return to Sangram AI Desktop. Your Arena will connect automatically. You can now close this tab.</p>:
        <form className="desktop-pair" onSubmit={approve}>
          <p>Connect as <strong>{user.email}</strong> for up to 30 minutes. This allows the app to view your email, plan and free quota, and start, read and stop your battles. Free limits are shared with the website. Purchases are disabled.</p>
          <label>Code from your PC
            <input value={code} maxLength={8} autoComplete="off" spellCheck={false}
              onChange={e=>setCode(e.target.value.trim().toUpperCase())}/>
          </label>
          <button className="studio-primary" disabled={!/^[0-9A-F]{8}$/.test(code)||state==='busy'}>{state==='busy'?'Connecting…':'Approve free Arena access'}</button>
          {state==='error'&&<p role="alert">Pairing unavailable or code expired. Request a fresh code from your desktop.</p>}
        </form>}
  </Guide>
}
