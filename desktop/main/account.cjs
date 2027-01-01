'use strict'
const { randomBytes,createHash } = require('node:crypto')
const origin = 'https://sangramai.tech'
const paths = ['pair','exchange','account','logout']
async function request(path,body,token) {
  if (!paths.includes(path)) throw Error('path')
  const r = await fetch(origin+'/api/desktop/'+path,{
    method:body ? 'POST':'GET', redirect:'error', credentials:'omit', signal:AbortSignal.timeout(45000),
    headers:{'Content-Type':'application/json',...(token ? {Authorization:'Bearer '+token}:{})},
    ...(body ? {body:JSON.stringify(body)}:{})
  })
  if (r.status===401) return {state:'expired'}
  if (r.status===429) return {state:'limited'}
  if (r.status===404 || r.status===403) return {state:'held'}
  if (r.status===409) return {state:'pending'}
  if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) throw Error('service')
  return r.json()
}
function account(vault,open,call=request) {
  let pair
  const status=async()=>{
    const token=vault.token()
    if(!token) return {state:'guest'}
    const result=await call('account',null,token)
    if(result.state==='expired') vault.forget()
    if(!result.plan) return {state:result.state || 'offline'}
    const {status,used,limit,renews,price,currency,interval,name}=result.plan
    return {state:'connected',email:result.email,profile:result.profile,freeArena:result.freeArena===true,
      plan:{status,used,limit,renews,price,currency,interval,name}}
  }
  return async action=>{
    try {
      if (action==='logout') {
        pair=null
        const token=vault.token()
        vault.forget()
        if(token) try {
          const response=await call('logout',{},token)
          if(response.signedOut!==true && response.state!=='expired')return {state:'localLogout'}
        } catch { return {state:'localLogout'} }
        return {state:'guest'}
      }
      if (action==='pair') {
        if (!vault.secure()) return {state:'locked'}
        const verifier=randomBytes(32).toString('hex')
        const result=await call('pair',{challenge:createHash('sha256').update(verifier).digest('hex')})
        if(!/^[a-f0-9]{32}$/.test(result.id) || !/^[A-F0-9]{8}$/.test(result.code)) return {state:result.state || 'held'}
        pair={id:result.id,verifier,code:result.code}
        await open(origin+'/desktop/connect#'+result.id)
        return {state:'pending',code:result.code}
      }
      if(action==='exchange') {
        if(!pair) return {state:'expired'}
        const current=pair
        const result=await call('exchange',{id:current.id,verifier:current.verifier})
        if (pair!==current) return {state:'guest'}
        if(!result.token) return {state:result.state || 'expired',code:pair.code}
        vault.remember(result.token)
        pair=null
      }
      return await status()
    } catch { return {state:'offline'} }
  }
}
module.exports={account,origin,request}
