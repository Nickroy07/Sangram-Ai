import { seeds,linksFor } from './shapes'

// Low-power path. Reuse the same 3D coordinates, render fewer points and
// redraw on demand for reduced motion. Never depend on the GPU module here.
export function software(canvas,get,count){
  const ctx=canvas.getContext('2d',{alpha:true})
  const random=seeds(count), projected=new Float32Array(count*2)
  const colors=['#1673ff','#ff9f18','#e1efff','#0cd9d7','#81cbff','#ffdb85','#fff','#58ffeb']
  let prev,edges
  if (!ctx) throw Error('Canvas not supported')
  return {
    resize(w,h,dpr){
      canvas.width=w*dpr
      canvas.height=h*dpr
      ctx.setTransform(dpr,0,0,dpr,0,0)
    },
    draw({from,to,mix,box,time,limit,mouse,controls,selection,alpha,quality}){
      const a=get(from), b=get(to)
      const [ox,oy,w,h]=box
      ctx.clearRect(0,0,canvas.width,canvas.height)
      ctx.globalCompositeOperation='lighter'
      const turn=time*.14, co=Math.cos(turn), si=Math.sin(turn)
      const scale=Math.min(1.95,Math.max(.92,w/310))/quality
      const burst=4*mix*(1-mix)
      const kind=mix<.5?from:to
      const pair=kind==='pair'||kind==='duel'||kind==='exchange'
      for(let i=0;i<limit;i++){
        const j=i*4, k=random[j], group=random[j+3]
        let x=a[j]+mix*(b[j]-a[j])
        let y=a[j+1]+mix*(b[j+1]-a[j+1])
        let z=a[j+2]+mix*(b[j+2]-a[j+2])
        let light=1
        const tone=(mix<.5?a:b)[j+3],side=tone===0?-1:1
        const phase=k*104+time
        if(pair || kind==='globe'||kind==='models'||kind==='core'){
          const cx=kind==='duel'?side*.605:pair?side*.385:kind==='models'?group*2/3:0
          if(kind==='exchange')x*=1-controls[1]*.026
          const wobble=.015*Math.sin(phase+x*2)
          if(!pair || Math.abs(x)>.09){
            const u=x-cx
            x=cx+u*co-z*si
            z=z*co+u*si
          }
          y+=wobble+(pair?side*.035*Math.sin(time*.37):0)
          if(kind==='models'){
            const [hover,first,second,q]=selection
            const dest=first===group?-.48:second===group?.48:0
            const mag=(hover===group?1.13:1)+q*.1
            x=(x-cx)*mag+cx*(1-q)+q*dest
            y*=mag
            light=(dest===0?1-q:1)*(hover===9||hover===group?1:.5)
          }
        }else if(kind==='chart'){
          y=.5-(.5-y)*controls[3]
          z=0
        }else if(kind==='brain'){
          x+=z*.22*Math.sin(turn)+side*controls[0]*.1
          if(controls[2] && Math.abs(y-(controls[2]-3.5)*.25)<.17) light=1.75
        }else{
          x+=z*.09*Math.sin(turn)
          y+=.012*Math.sin(time)
        }
        x+=burst*(random[j+1]-.5)*1.25
        y+=burst*(random[j+2]-.5)*1.25
        const depth=1+z*.21
        let px=ox+w*x*depth,py=oy+h*y*depth
        const dx=px-mouse[0],dy=py-mouse[1],distance=dx*dx+dy*dy
        if(distance<9600){
          const force=(1-distance/9600)*.87
          px+=(dx-.34*dy)*force
          py+=(dy+.34*dx)*force
        }
        projected[i*2]=px
        projected[i*2+1]=py
        const size=(.68+1.12*k+(k>.986?1.14:0))*scale*depth
        ctx.globalAlpha=Math.min(1,Math.max(0,alpha*light*(.39+z*.32+.2*Math.sin(phase)+.25*k)))
        ctx.fillStyle=colors[(tone>2?3:Math.round(tone))+(k>.79?4:0)]
        ctx.fillRect(px,py,size,size)
      }
      if(!burst && from!=='chart' && from!=='models'){
        if(prev!==from){edges=linksFor(a);prev=from}
        ctx.globalAlpha=alpha*.125
        ctx.strokeStyle='#bddbff'
        ctx.lineWidth=.62
        ctx.beginPath()
        for(let i=0;i<edges.length && edges[i+1]<limit;i+=2){
          const p=edges[i]*2,q=edges[i+1]*2
          ctx.moveTo(projected[p],projected[p+1])
          ctx.lineTo(projected[q],projected[q+1])
        }
        ctx.stroke()
      }
      ctx.globalAlpha=1
    },
    dispose(){}
  }
}
