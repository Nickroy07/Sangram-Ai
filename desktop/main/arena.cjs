'use strict'
const {origin} = require('./account.cjs')
const pins = Object.freeze({
  oss120:['openai/gpt-oss-120b','GPT-OSS 120B'],
  oss20:['openai/gpt-oss-20b','GPT-OSS 20B'],
  qwen27:['qwen/qwen3.8-27b','Qwen3.8 27B']
})
const uuid = v => typeof v==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v)
const known = id => typeof id==='string' && Object.hasOwn(pins,id)
function catalog(list){
  if(!Array.isArray(list)) return []
  return Object.entries(pins).flatMap(([id,[route,name]])=>{
    const rows=list.filter(m=>m?.id===id)
    return rows.length===1 && rows[0].provider==='Groq' && rows[0].apiModel===route && rows[0].is_available===true
      ? [{id,name}]:[]
  })
}
function validate(input) {
  const {question,context,modelA,modelB,consent,clientBattleId}=input
  if(!uuid(clientBattleId)||!known(modelA)||!known(modelB)||modelA===modelB||consent!=='groq-v1'||
      typeof question!=='string'||typeof context!=='string'||[...question.trim()].length<10||
      [...question].length>1000||Buffer.byteLength(question+context)>1600) throw Error('draft')
  return {question,context,modelA,modelB,archetypeA:'logician',archetypeB:'visionary',consent,clientBattleId}
}
function progress(data,id){
  if(data?.id!==id || !['completed','failed','running','pending'].includes(data.status) ||
      !Array.isArray(data.messages) || data.messages.length>8) throw Error('battle')
  const messages=data.messages.map((m,i)=>{
    if(!known(m.modelId)||m.speaker!=='AB'[i%2]||m.round!==Math.floor(i/2)+1||
        typeof m.text!=='string'||!m.text.trim()||m.text.length>8000) throw Error('message')
    return {author:pins[m.modelId][1],text:m.text,round:m.round,files:[]}
  })
  if(data.status==='completed'){
    if(messages.length!==8 || typeof data.finalAnswer!=='string'|| !data.finalAnswer.trim()|| data.finalAnswer.length>8000) throw Error('missing answer')
    messages.push({author:'Synthesis',text:data.finalAnswer,round:5,files:[]})
  }
  return {state:'ok',status:data.status,messages}
}
function createArena(store,send=fetch){
  let sending=false
  return async function arena(action,value) {
    if(!['catalog','capacity','start','read','cancel'].includes(action)) throw Error('action')
    const token=action==='catalog'?null:store.token()
    if(action!=='catalog'&&!token)return {state:'expired'}
    let route=action
    let body
    if(action==='read'||action==='cancel'){
      if(!uuid(value))throw Error('id')
      route='battles/'+value
      if(action==='cancel'){route+='/cancel';body={}}
    }
    if(action==='start'){
      if(sending)return {state:'busy'}
      body=validate(value)
      route='battles'
      sending=true
    }
    try{
      const url=origin+(action==='catalog'?'/api/models':'/api/desktop/'+route)
      const r=await send(url,{method:body?'POST':'GET',redirect:'error',credentials:'omit',
        signal:AbortSignal.timeout(45000),headers:{Accept:'application/json',
          ...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},
        ...(body?{body:JSON.stringify(body)}:{})})
      if(token&&store.token()!==token)return {state:'expired'}
      if(!r.ok)return {state:({401:'expired',403:'held',404:'held',429:'limited',422:'invalid',400:'invalid'})[r.status]||'offline'}
      if(!r.headers.get('content-type')?.includes('application/json'))throw Error('response')
      const data=await r.json()
      if(action==='catalog')return {state:'ok',models:catalog(data)}
      if(action==='read')return progress(data,value)
      if(action==='cancel' && data.success===true)return {state:'ok'}
      if(action==='start' && uuid(data.battleId))return {state:'ok',id:data.battleId}
      if(action==='capacity'){
        const {accountLimit,accountRemaining,siteLimit,siteRemaining,reason,retryIn}=data
        if([accountLimit,accountRemaining,siteLimit,siteRemaining,retryIn].every(n=>Number.isSafeInteger(n)&&n>=0)
            &&accountRemaining<=accountLimit&&siteRemaining<=siteLimit&&[null,'account','shared','busy','cooldown'].includes(reason))
          return {state:'ok',accountLimit,accountRemaining,siteLimit,siteRemaining,reason,retryIn}
      }
      throw Error('response')
    }catch{return {state:'offline'}}
    finally{if(action==='start')sending=false}
  }
}
module.exports={createArena,pins,catalog,validate,progress,uuid}
