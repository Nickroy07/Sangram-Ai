import React, { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { GoogleSignInButton } from '../../components/common/GoogleSignInButton'
import { useAuth } from '../../context/AuthContext'
import { apiRequest } from '../../services/apiClient'
import { Guide } from '../../components/Guide'
import './desktopPage.css'

const version='1.1.0'
const file='Sangram-AI-Setup-v'+version+'-win-x64.exe'
const release='https://github.com/Nickroy07/Sangram-Ai/releases'
const href=release+'/download/desktop-v'+version+'/'+file
const sha256='4b18b903f2231820e328bae5ca836711e4ca6610267e738f8e496521bcefac25'
const size='122.1'

export function DesktopPage(){
  return <div className="desktop-release">
    <header>
      <div className="dt-copy">
        <div className="desktop-tag"><i/> WINDOWS BETA · V{version}</div>
        <h1>Sangram AI<br/><em>for Windows</em></h1>
        <p>Pick two models. Follow four rounds of debate and get one recommendation. Use the same Google account and free battles as the web Arena.</p>
        <a className="dt-download" href={href}>
          <svg aria-hidden="true" viewBox="0 0 20 20" width="19" height="19" fill="currentColor"><path d="M1 1h8.25v8.25H1zm9.75 0H19v8.25h-8.25zM1 10.75h8.25V19H1zm9.75 0H19V19h-8.25z"/></svg>
          Download for Windows <span aria-hidden="true">↓</span>
        </a>
        <small>Windows 10 / 11 · x64 · {size} MB · Free</small>
        <div className="dt-notice"><strong>Unsigned beta</strong> Windows may show a security warning. Keep Windows protections on. If blocked, <a href="/app/arena/new">use the web Arena</a>.</div>
      </div>
      <figure>
        <img src="/desktop-arena-1.1.png" width="1320" height="860" alt="Sangram AI desktop Arena with two selectable models and a question composer"/>
        <figcaption>THE DESKTOP ARENA <span>01 / WINDOWS</span></figcaption>
      </figure>
    </header>
    <section>
      <div className="desktop-tag">GET STARTED</div>
      <h2>From download to debate</h2>
      <ol>
        <li><b>01</b><div><h3>Install Sangram AI</h3><p>Allow 1 GB of free disk space. Open the installer and follow the wizard, then launch Sangram AI from Start. No developer tools or API key required.</p></div></li>
        <li><b>02</b><div><h3>Connect with Google</h3><p>Choose Sign in with Google in the app. On sangramai.tech, enter the code shown on your PC and approve access. Never enter a code someone else sends you.</p></div></li>
        <li><b>03</b><div><h3>Start a free battle</h3><p>Choose two available models and review your question and any attached text before sharing with Groq. Cloud battles require internet. You share two attempts per rolling 24 hours with the website, subject to community capacity. Failed attempts count.</p></div></li>
      </ol>
    </section>
    <section className="dt-integrity">
      <h2>Release details</h2>
      <p>Version {version} opens New Chat directly in the Arena, uses the live model catalog, and keeps local history encrypted. No paid fallback or automatic updates.</p>
      <p>macOS, Linux and mobile users can <a href="/app/arena/new">open Sangram AI in a browser</a>.</p>
      <details><summary>Verify the download with SHA-256</summary>
        <p>Compare the installer’s SHA-256 with this value. If they differ, delete the file. A matching hash confirms file integrity. The installer has no publisher signature.</p>
        <code>{sha256}</code>
      </details>
      <a href={release+'/tag/desktop-v'+version} rel="noreferrer" target="_blank">Release notes on GitHub ↗</a>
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
