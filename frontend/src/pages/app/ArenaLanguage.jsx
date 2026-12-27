import React, {useState} from 'react'

export function useArenaLanguage() {
  const [hi,setHi]=useState(()=>{
    try { return sessionStorage.getItem('sangram-arena-language')==='hi' }
    catch { return false }
  })
  const tr=(english,hindi)=>hi?hindi:english
  const toggle=()=>{
    try { sessionStorage.setItem('sangram-arena-language',hi?'en':'hi') } catch {}
    setHi(!hi)
  }
  const control=<span style={{display:'inline-flex',alignItems:'center',marginInlineStart:8}}>
    <button type="button" data-language-switch onClick={toggle}
      style={{minHeight:36,minWidth:60,borderRadius:12,border:'1px solid currentColor',color:'inherit',padding:'4px 10px',background:'transparent',cursor:'pointer'}}
      aria-label={tr('Switch arena to Hindi','अखाड़े की भाषा अंग्रेज़ी करें')}>
      <span lang={hi?'en':'hi'}>{tr('हिन्दी','English')}</span>
    </button>
    <span className="aw-sr" aria-live="polite" aria-atomic="true">{tr('Arena language is English','अखाड़े की भाषा हिन्दी है')}</span>
  </span>
  return {hi,tr,control,lang:hi?'hi':'en'}
}
