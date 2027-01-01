import React from 'react'
import mark from '../../frontend/public/favicon.png'

export function Mark({small=false}:{small?:boolean}) {
  if(small)return <img src={mark} width="34" height="34" alt="" className="smallmark"/>
  return <div className="sculpture" aria-hidden="true">
    <svg viewBox="0 0 470 108" fill="none">
      <defs>
        {['#49ded8','#af88ff'].map((color,i)=><linearGradient id={'beam'+i} x1="0" y1="0" x2="1" y2="0" key={color}>
          <stop stopColor={color} stopOpacity="0"/><stop offset=".56" stopColor={color}/>
          <stop offset="1" stopColor={color} stopOpacity=".28"/>
        </linearGradient>)}
      </defs>
      {[0,1].map(side=><g key={side} transform={side?'translate(470 108) scale(-1 -1)':''}>
        {Array.from({length:22},(_,i)=><path key={i} opacity={0.22+i*.018} stroke={'url(#beam'+side+')'}
          strokeWidth=".82" d={'M0 54 C62 '+(41+i)+' 76 '+(106-i*4.1)+' 118 54 S 161 '+(2+i*4.6)+' 200 54 Q 222 64 235 54'}/>)}
        {Array.from({length:45},(_,i)=><circle key={i} cx={42+(i*61)%164} cy={54+Math.sin(i*1.75)*(8+(i*19)%34)}
          r={i%4===0?1.18:.68} fill={side?'#c8a2ff':'#6cdada'} opacity={.24+i%5*.13}/>)}
      </g>)}
    </svg>
    <div><img src={mark} alt="" width="66" height="66"/></div>
  </div>
}
