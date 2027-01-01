import React, { useLayoutEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Cursor, Stage } from '../cosmos/Stage'

const sections=[['home','Home'],['features','Features'],['how-it-works','How it works'],['models','Models'],['about','About']]
export const founderUrl='https://in.linkedin.com/in/𝑵𝒊𝒌𝒉𝒊𝒍-𝑴𝒂𝒉𝒂𝒍𝒆-🐧-189168307'
const repo='https://github.com/Nickroy07/Sangram-Ai'
export function Arrow({down=false}){
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
    <path d={down?'M12 3v17M4 12l8 8 8-8':'M5 19 19 5M5 5h14v14'}/>
  </svg>
}
function Wordmark(){
  return <Link className="cx-brand" aria-label="Sangram AI Home" to="/home"><img src="/favicon.png" alt="" width="41" height="41"/>SANGRAM AI</Link>
}
export function BattleLink({children='Start a free battle',to='/app/arena/new'}){
  const {authConfig}=useAuth()
  if(!authConfig.free_battles && (!authConfig.email_delivery || authConfig.email_delivery==='paused'))
    return <Link className="cx-button" to="/home#how-it-works">See an example <Arrow/></Link>
  return <Link className="cx-button" to={to}>{children}<Arrow/></Link>
}

export function PublicLayout(){
  const {user,authConfig}=useAuth()
  const location=useLocation()
  const root=useRef(null), header=useRef(null), toggle=useRef(null), menu=useRef(null)
  const [open,setOpen]=useState(false)
  const home=['/','/home'].includes(location.pathname)
  const [current,setCurrent]=useState('home')
  const standard=authConfig.email_delivery && authConfig.email_delivery!=='paused'
  useLayoutEffect(()=>{
    setOpen(false)
    const id=location.hash.slice(1)
    const section=id&&document.getElementById(id)
    if(section)section.scrollIntoView({behavior:'instant'})
    else window.scrollTo({top:0,behavior:'instant'})
    const nodes=[...root.current.querySelectorAll('[data-chapter]')]
    function update(){
      header.current.classList.toggle('scrolled',scrollY>32)
      const active=nodes.filter(n=>n.getBoundingClientRect().top<innerHeight*.42).at(-1)
      setCurrent(home?active?.dataset.chapter||'home':location.pathname.slice(1))
    }
    update()
    window.addEventListener('scroll',update,{passive:true})
    return ()=>window.removeEventListener('scroll',update)
  },[location.key,home])
  useLayoutEffect(()=>{
    if(!open)return
    const dialog=menu.current
    dialog.showModal()
    return ()=>dialog.close()
  },[open])

  function nav(){
    return sections.map(([slug,label],i)=>{
      const props={'aria-current':current===slug?'location':undefined,style:{'--i':i},onClick:()=>setOpen(false)}
      return home?<a key={slug} {...props} href={'#'+slug}>{label}</a>:<Link key={slug} {...props} to={'/'+slug}>{label}</Link>
    })
  }
  const sign=<Link to={user&&!standard?'/account':'/auth/login'}>{user?'My account':'Sign in'}</Link>
  return <div ref={root} className={'public-layout cx-site '+(home?'cx-home':'cx-sub')}>
    <Stage root={root} home={home}/>
    <header className="cx-bar" ref={header}>
      <Wordmark/>
      <nav aria-label="Primary navigation" className="cx-nav">{nav()}<Link to="/download" aria-current={current==='download'?'page':undefined}>Download</Link></nav>
      <div className="cx-actions">
        {sign}
        <BattleLink>Start a battle</BattleLink>
        <button type="button" ref={toggle} className="cx-burger" aria-label="Toggle navigation menu"
          aria-expanded={open} aria-controls="cx-menu" onClick={()=>setOpen(true)}><i/><i/></button>
      </div>
    </header>
    <dialog ref={menu} id="cx-menu" aria-label="Navigation" className="cx-menu" onCancel={()=>setOpen(false)}
      onClick={e=>{if(e.target.closest('a'))setOpen(false)}}>
      <div><Wordmark/><button type="button" className="cx-burger" aria-label="Close menu" onClick={()=>setOpen(false)}>×</button></div>
      <nav aria-label="Mobile navigation">{nav()}<Link style={{'--i':5}} to="/download">Download</Link><Link style={{'--i':6}} to="/faq">FAQ</Link></nav>
      <div>{sign}<BattleLink>Start a battle</BattleLink></div>
    </dialog>
    <main className="cx-main"><Outlet/></main>
    <footer className="cx-foot">
      <div><Wordmark/><span>Different Minds. One Arena.</span>
        <a href="mailto:nikhil@sangramai.tech">nikhil@sangramai.tech</a></div>
      <nav aria-label="Explore">{sections.slice(1).map(([id,name])=><Link key={id} to={'/'+id}>{name}</Link>)}
        <Link to="/download">Download for Windows</Link>
        <Link to="/faq">FAQ</Link>{standard&&<><Link to="/pricing">Pricing</Link><Link to="/contact">Contact</Link></>}
      </nav>
      <nav aria-label="Connect"><a href="/nikhil-mahale.html">Nikhil Mahale, Founder</a>
        <a href="https://www.linkedin.com/company/sangram-ai/" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a>
        <a href={repo} target="_blank" rel="noopener noreferrer">GitHub ↗</a>
      </nav>
      <nav aria-label="Legal"><Link to="/privacy">Privacy Policy</Link><Link to="/terms">Terms of Service</Link>
        <Link to="/cookie-policy">Cookie Policy</Link><Link to="/refund-policy">Refund Policy</Link>
      </nav>
      <small>© {new Date().getFullYear()} Sangram AI</small>
    </footer>
    <Cursor/>
  </div>
}
