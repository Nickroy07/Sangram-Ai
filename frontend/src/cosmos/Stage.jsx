import React, { useLayoutEffect, useRef } from 'react'

const qa=import.meta.env.MODE==='scenechecks'
export function Stage({root,home}){
  const layer=useRef(null)
  const scene=useRef(null)
  const meter=useRef(null)
  const stats=useRef(null)
  useLayoutEffect(()=>{
    const target=layer.current
    const host=target.closest('.cx-site')
    const pref=matchMedia('(prefers-reduced-motion: reduce)')
    const connection=navigator.connection
    const once='sangram-arrival-v1'
    let stop,active=true,timer,version=0
    function boot(){
      const started=performance.now()
      const token=++version
      stop?.()
      clearTimeout(timer)
      const test=qa?new URLSearchParams(location.search).get('check'):null
      const still=pref.matches||!!connection?.saveData||test==='reduced'
      let intro=false
      try{intro=home&&!still&&!window.location.hash&&!window.scrollY&&!sessionStorage.getItem(once)}catch{}
      host.classList.toggle('cx-enter',intro)
      host.classList.toggle('cx-still',still)
      scene.current.hidden=!intro
      if(intro){
        host.style.setProperty('--reveal',0)
        timer=setTimeout(()=>{host.classList.remove('cx-enter');if(scene.current)scene.current.hidden=true},2550)
      }
      function progress(part){
        if(!active||token!==version)return
        meter.current.style.transform='scaleX('+part+')'
        if(part===1 && intro){try{sessionStorage.setItem(once,'1')}catch{}}
      }
      progress(.08)
      import('./engine').then(({mountScene})=>{
        if(!active||token!==version)return
        if(intro&&performance.now()-started>550){
          intro=false
          host.classList.remove('cx-enter')
          scene.current.hidden=true
        }
        stop=mountScene({root:host,layer:target,progress,still,intro,noGPU:test==='software',
          stats:qa?info=>{if(stats.current)stats.current.textContent=JSON.stringify(info)}:undefined})
      }).catch(()=>{host.classList.remove('cx-enter');if(scene.current)scene.current.hidden=true})
    }
    boot()
    pref.addEventListener('change',boot)
    connection?.addEventListener?.('change',boot)
    return ()=>{
      active=false
      stop?.()
      clearTimeout(timer)
      host.classList.remove('cx-enter')
      target.classList.remove('cx-ready')
      pref.removeEventListener('change',boot)
      connection?.removeEventListener?.('change',boot)
    }
  },[root,home])
  return <>
    <div className="cx-space" aria-hidden="true">
      <div className="cx-stars"/>
      <div ref={layer} className="cx-stage"/>
    </div>
    <div aria-hidden="true" className="cx-intro" hidden ref={scene}>
      <strong>SANGRAM AI</strong><p>Different Minds. One Arena.</p>
    </div>
    <div aria-hidden="true" className="cx-progress"><i ref={meter}/></div>
    {qa&&<output style={{position:'fixed',bottom:0,zIndex:1000,font:'11px monospace',background:'#111'}} ref={stats}/>}
  </>
}

export function Cursor(){
  const ring=useRef(null),dot=useRef(null)
  useLayoutEffect(()=>{
    const media=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)')
    const host=ring.current.closest('.cx-site')
    let x,y,mx,my,frame=0,magnet
    function track(){
      x+=(mx-x)*.23;y+=(my-y)*.23
      ring.current.style.transform='translate3d('+x+'px,'+y+'px,0)'
      frame=Math.abs(x-mx)+Math.abs(y-my)>.25?requestAnimationFrame(track):0
    }
    const reset=()=>{
      if(magnet){magnet.style.translate='';magnet=null}
    }
    const hide=()=>{host.classList.remove('cx-point');reset()}
    function move(e){
      if(!media.matches||host.classList.contains('cx-still')||e.pointerType!=='mouse'||e.target.closest('dialog,input,select,textarea,[contenteditable],p,h1,h2,h3,summary,code'))return hide()
      const link=e.target.closest('a,button')
      if(link!==magnet)reset()
      if(link?.classList.contains('cx-button')){
        magnet=link
        const r=link.getBoundingClientRect()
        link.style.translate=((e.clientX-r.x-r.width/2)*.058)+'px '+((e.clientY-r.y-r.height/2)*.13)+'px'
      }
      mx=e.clientX;my=e.clientY
      if(x===undefined){x=mx;y=my}
      host.classList.add('cx-point')
      ring.current.classList.toggle('cx-over',!!link)
      dot.current.style.transform='translate3d('+mx+'px,'+my+'px,0)'
      if(!frame)track()
    }
    host.addEventListener('pointermove',move)
    host.addEventListener('pointerleave',hide)
    media.addEventListener('change',hide)
    return ()=>{
      cancelAnimationFrame(frame)
      hide()
      host.removeEventListener('pointermove',move)
      host.removeEventListener('pointerleave',hide)
      media.removeEventListener('change',hide)
    }
  },[])
  return <><i aria-hidden="true" ref={ring} className="cx-cursor"/><i aria-hidden="true" ref={dot} className="cx-dot"/></>
}
