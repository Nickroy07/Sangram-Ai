import { makeTarget, particleLimit, sampleMark } from './shapes'
import { clamp, ease, locate, measure } from './timeline'
import { software } from './software'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

async function readLogo(small){
  const img=new Image()
  img.src=small?'/favicon.png':'/sangram-logo.png'
  await img.decode()
  const surface=document.createElement('canvas')
  surface.width=surface.height=192
  const c=surface.getContext('2d',{willReadFrequently:true})
  c.drawImage(img,0,0,192,192)
  return sampleMark(c.getImageData(0,0,192,192).data,192)
}

export function mountScene({root,layer,progress,still,intro,stats,noGPU}){
  let stopped=false,raf=0,render,observer,trigger,canvas,frames=[],w,h,count,cap,dpr,logo
  let clock=0,last=0,previous=0,offset=0,velocity=0,firstFrame=0,elapsed=0,quality=1,frameCount=0
  let controls=[0,0,0,1],selection=[9,9,9,0],pointer=[-400,-400],mouse=[-400,-400],usingGL=false
  const targets=new Map(),clean=[]
  const budget=width=>usingGL?particleLimit(width,navigator.hardwareConcurrency||4,navigator.deviceMemory||4):width<=740?6300:15200
  const drawCount=()=>Math.floor(Math.min(count,budget(w))*quality*quality)
  let due=0,idle=0
  const get=kind=>{
    if(!targets.has(kind)) targets.set(kind,makeTarget(kind,count,logo))
    return targets.get(kind)
  }
  const introEl=root.querySelector('.cx-intro')
  const listen=(obj,key,fn,options={passive:true})=>{
    obj.addEventListener(key,fn,options)
    clean.push(()=>obj.removeEventListener(key,fn,options))
  }
  function finishIntro(){
    intro=false
    root.classList.remove('cx-enter')
    if(introEl) introEl.hidden=true
  }
  function schedule(){
    if(!stopped && !document.hidden && !raf && render) raf=requestAnimationFrame(tick)
  }
  function update(){
    offset=Math.max(0,window.scrollY)
    if(offset>2 && intro) finishIntro()
    schedule()
  }
  function layout(){
    if(stopped || !render)return
    const rect=layer.getBoundingClientRect()
    const width=Math.round(rect.width),height=Math.round(rect.height)
    if(width!==w||height!==h){
      w=width
      h=height
      cap=drawCount()
      dpr=Math.min(window.devicePixelRatio||1,w<=740?1.65:1.5,Math.max(.88,Math.sqrt(2800000/(w*h))))
      render.resize(w,h,dpr*quality)
    }
    frames=measure(root,w,h)
    update()
  }
  function watch(){
    trigger=ScrollTrigger.create({trigger:root,start:'top top',end:'bottom bottom',onUpdate:update,onRefresh:layout})
    observer=new ResizeObserver(layout)
    observer.observe(root)
    observer.observe(layer)
    root.querySelectorAll('[data-shape], [data-chapter]').forEach(el=>observer.observe(el))
    listen(window,'scroll',update)
    listen(window,'keydown',finishIntro)
    listen(window,'pointerdown',finishIntro)
    listen(document,'visibilitychange',()=>{last=0;elapsed=0;frameCount=0;schedule()})
    listen(root,'sky-change',update)
    if(!still){
      listen(window,'pointermove',e=>{if(e.pointerType==='mouse')pointer=[e.clientX,e.clientY]})
      listen(document.documentElement,'pointerleave',()=>{pointer=[-400,-400]})
    }
    layout()
  }
  function tick(now){
    raf=0
    if(stopped||document.hidden||!w||!frames.length)return
    if(!firstFrame) firstFrame=now
    const dt=last?now-last:16.7
    if(last && !still && now+1<due){schedule();return}
    const interval=1000/(usingGL?60:30)
    due=(last && now-due<interval?due:now)+interval
    last=now
    const step=Math.min(65,dt)/1000
    if(!still)clock+=step
    const smoothing=still?1:1-Math.exp(-step*9)
    const follow=(v,target)=>v+(target-v)*smoothing
    const data=root.dataset
    const stage=locate(frames,offset,h,still,w<=740)
    const feat=Number(data.feature||0)
    const model=Number(data.highlight??9)
    const focus=data.duel==='yes'
    controls[0]=follow(controls[0],feat===1?1:0)
    controls[1]=follow(controls[1],stage.current.kind==='exchange'?Number(data.round||0):0)
    controls[2]=feat
    controls[3]=Number(data.chart??1)
    selection[0]=model
    if(focus){selection[1]=Number(data.a);selection[2]=Number(data.b)}
    selection[3]=follow(selection[3],focus?1:0)
    if(pointer[0]<0 || mouse[0]<0) mouse=pointer.slice()
    else {mouse[0]=follow(mouse[0],pointer[0]);mouse[1]=follow(mouse[1],pointer[1])}
    velocity=follow(velocity,still?0:Math.max(-3,Math.min(3,(offset-previous)*.034)))
    previous=offset
    if(frames.length===1){stage.alpha=.085;stage.box[1]=h*.36}
    if(intro && introEl.hidden)finishIntro()
    if(intro){
      const t=(now-firstFrame)/1000,half=Math.min(w*.24,h*.17)
      const expand=ease((t-1.08)/.82)
      const center=[w/2,h*.435,half,half]
      stage.from=t<1.08?'void':'mark'
      stage.to=t<1.08?'mark':'pair'
      stage.mix=t<1.08?ease(t/.76):expand
      stage.box=stage.box.map((v,j)=>center[j]*(1-expand)+v*expand)
      stage.alpha=ease(t/.38)
      introEl.style.opacity=String(ease((t-.26)/.36)*(1-ease((t-1.06)/.36)))
      root.style.setProperty('--reveal',ease((t-1.15)/.62))
      if(t>=1.9)finishIntro()
    }
    if(data.finale==='yes' && stage.from==='mark'){
      stage.box[2]*=1.05
      stage.box[3]*=1.05
    }
    const [x,y,r]=stage.box
    layer.style.setProperty('--sky-x',x+'px')
    layer.style.setProperty('--sky-y',y+'px')
    layer.style.setProperty('--sky-w',r+'px')
    try {
      render.draw({...stage,time:clock,velocity,controls,selection,mouse,quality,limit:cap})
    } catch {
      suspend()
      if(usingGL){w=0; start(null); layout()}
      return
    }
    if(!layer.classList.contains('cx-ready')){
      layer.classList.add('cx-ready')
      progress(1)
    }
    if(!still && now-firstFrame>2200 && dt<450){
      elapsed+=dt
      frameCount++
      if(elapsed>2000){
        const fps=frameCount*1000/elapsed
        stats?.({renderer:usingGL?'WebGL2':'Canvas2D',fps:Math.round(fps),points:cap,ratio:(quality*dpr).toFixed(2)})
        if(fps<(usingGL?36:23) && quality>.61){
          quality*=.84
          cap=drawCount()
          render.resize(w,h,dpr*quality)
        }
        frameCount=0
        elapsed=0
      }
    }
    if(!still)schedule()
  }
  function suspend(){
    cancelAnimationFrame(raf)
    raf=0
    render?.dispose()
    render=null
    layer.classList.remove('cx-ready')
    finishIntro()
  }
  function start(module){
    if(stopped)return
    canvas=document.createElement('canvas')
    layer.replaceChildren(canvas)
    const width=innerWidth
    const context=module && canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false,powerPreference:'low-power'})
    usingGL=!!context
    count=budget(width)
    cap=count
    targets.clear()
    try{
      render=usingGL?module.gpu(canvas,context,get,count):software(canvas,get,count)
    }catch(error){
      if(!usingGL)throw error
      start(null)
      return
    }
    if(usingGL){
      listen(canvas,'webglcontextlost',e=>{
        e.preventDefault()
        if(stopped)return
        suspend()
        // A new software canvas keeps the experience usable during driver recovery.
        w=0
        start(null)
        layout()
      },{passive:false})
      listen(canvas,'webglcontextrestored',()=>{
        if(stopped)return
        suspend()
        w=0
        start(module)
        layout()
      })
    }
    progress(.86)
  }
  async function boot(){
    progress(.22)
    const module = still||noGPU?null:import('./gpu').catch(()=>null)
    logo=await readLogo(still||innerWidth<=740||!root.querySelector('[data-shape=mark]'))
      .catch(()=>readLogo(true)).catch(()=>[])
    if(stopped)return
    progress(.52)
    start(await module)
    if(stopped)return
    if(!intro||window.scrollY||!usingGL||!logo.length)finishIntro()
    watch()
    if(usingGL && window.requestIdleCallback){
      const queue=[...new Set(frames.map(frame=>frame.kind))]
      function warm(deadline){
        if(stopped||!usingGL||document.hidden)return
        if(deadline.timeRemaining()>12) get(queue.shift())
        if(queue.length)idle=requestIdleCallback(warm)
      }
      idle=requestIdleCallback(warm)
    }
    if(still) stats?.({renderer:'Static',fps:0,points:count})
  }
  boot().catch(()=>{if(!stopped)suspend()})
  return ()=>{
    stopped=true
    if(idle)cancelIdleCallback(idle)
    trigger?.kill()
    observer?.disconnect()
    clean.forEach(fn=>fn())
    cancelAnimationFrame(raf)
    render?.dispose()
    layer.replaceChildren()
  }
}
