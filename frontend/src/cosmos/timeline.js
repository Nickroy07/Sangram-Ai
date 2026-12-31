export const clamp = x => Math.max(0,Math.min(1,x))
export const ease = x => clamp(x)**2*(3-2*clamp(x))
const blend = (a,b,t) => a+(b-a)*t

export function locate(frames,scroll,height,still=false,mobile=false){
  let i=0
  while(i<frames.length-1 && scroll>=frames[i+1].at) i++
  const a=frames[i],b=frames[i+1]||a
  const u=clamp((scroll-a.at)/Math.max(1,b.at-a.at))
  if(b.stickyEnd && a!==b){
    const box=a.box.slice()
    box[1]-=a.at
    return {from:a.kind,to:a.kind,mix:0,box,alpha:1,current:a,progress:u}
  }
  // Stay aligned with each artwork's measured DOM slot at both ends.
  // A long feature list enters view before the brain reaches the centre.
  // Complete the camera pass early to keep the first line clear.
  const dive=a.kind==='mark'&&b.kind==='brain'
  const t=still?Number(u>.5):ease((u-.19)/(dive&&!mobile?.46:.62))
  const current=t>.5?b:a
  const mix=t===1?0:t
  const from=t===1?b.kind:a.kind
  let to=t===1||t===0?a.kind:b.kind
  if(t===1) to=b.kind
  const burst=4*t*(1-t)
  const box=a.box.map((v,j)=>blend(v,b.box[j],t))
  box[1]-=scroll
  let alpha=1
  if(!still){
    const zoom=1+burst*(dive?1.85:.22)
    box[2]*=zoom
    box[3]*=zoom
    alpha=1-burst*(mobile?.91:dive?.65:.55)
    if(!mobile && a.kind!=='chart' && b.kind!=='chart') {
      box[1]=blend(box[1],height*.5,burst*.88)
    }
  }
  return {from,to,mix,box,alpha,current,progress:u}
}

export function measure(root,width,height){
  const items=[...root.querySelectorAll('[data-shape]')]
  if(!items.length) return [{kind:'globe',box:[width*.84,height*.36,width*.39,width*.39],at:0}]
  return items.flatMap((el,i)=>{
    const r=el.getBoundingClientRect()
    const kind=el.dataset.shape
    const cy=r.top+window.scrollY+r.height/2
    const aspect=kind==='pair'?.66:kind==='duel'?.39:kind==='models'?.26:1
    const radius=kind==='chart'?r.width/2:Math.min(r.width/2,r.height/(2*aspect))
    const frame={kind, at:i===0?0:cy-height*.5, box:[r.left+r.width/2,cy,radius,kind==='chart'?r.height:radius]}
    const pin=el.closest('.cx-round-stage')
    if(pin && getComputedStyle(pin).position==='sticky'){
      const parent=pin.parentElement.getBoundingClientRect(), child=pin.getBoundingClientRect()
      const distance=parent.height-child.height
      if(distance>0){
        frame.at=parent.top+window.scrollY-parseFloat(getComputedStyle(pin).top)
        frame.box[1]+=parent.top-child.top
        const box=frame.box.slice()
        box[1]+=distance
        return [frame,{...frame,stickyEnd:true,at:frame.at+distance,box}]
      }
    }
    return [frame]
  })
}
