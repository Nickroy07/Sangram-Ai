// Exercise only a disposable production container. No third-party browser automation dependencies.
import {spawn} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'

const base='http://127.0.0.1:8191'
const dir=mkdtempSync(join(tmpdir(),'preview-check-'))
const child=spawn(process.env.CHROME_BIN || 'google-chrome',['--headless=new','--no-first-run','--disable-background-networking',
  '--disable-dev-shm-usage','--disable-default-apps','--disable-sync','--disable-extensions','--remote-debugging-port=0','--user-data-dir='+join(dir,'profile'),
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','about:blank'],{stdio:['ignore','ignore','pipe']})
child.stderr.on('data',data=>{if(/FATAL|ERROR:.*sandbox/i.test(String(data))) console.error('Chrome launch diagnostic',String(data).slice(0,180))})
child.once('exit',code=>{if(code) console.error('Chrome exit',code)})
let ws, id=0, writes=0
const pending=new Map()
async function wait(fn,label) {
  for (let i=0;i<200;i++) {
    try {const result=await fn(); if(result) return result} catch {}
    await sleep(80)
  }
  throw Error(label)
}
function send(method,params={}) {
  return new Promise((resolve,reject)=>{
    pending.set(++id,{resolve,reject})
    ws.send(JSON.stringify({id,method,params}))
  })
}
async function js(expression){
  const r=await send('Runtime.evaluate',{expression,returnByValue:true})
  assert(!r.exceptionDetails,'DOM evaluation failed')
  return r.result.value
}
async function visit(path,selector){
  await send('Page.navigate',{url:base+path})
  await wait(()=>js('location.pathname==='+JSON.stringify(path)+' && !!document.querySelector('+JSON.stringify(selector)+')'),'load '+path).catch(async e=>{console.log('Revisit diagnostics',await js(`({ready:document.readyState, root:!!document.querySelector('#root'),scripts:document.scripts.length,body:document.body?.innerText?.length,assets:performance.getEntriesByType('resource').length})`));throw e})
}
async function choose(selector,index,touch){
  const button='document.querySelectorAll('+JSON.stringify(selector)+')['+index+']'
  await js(button+'.scrollIntoView({block:"center",behavior:"instant"})')
  await sleep(80)
  if(touch){
    const point=await js('(()=>{const b='+button+',r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return b.contains(document.elementFromPoint(x,y))?{x,y}:null})()')
    assert(point,'tap target obscured '+selector+' '+index)
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  } else {
    await js(button+'.focus()')
    assert(await js('document.activeElement==='+button),'focus')
    for(const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32})
  }
  await wait(()=>js(button+'.getAttribute("aria-pressed")==="true"'),'selection '+selector+' '+index)
  assert.equal(await js('document.querySelectorAll('+JSON.stringify(selector+'[aria-pressed="true"]')+').length'),1)
}
try {
  const port=await wait(()=>readFileSync(join(dir,'profile','DevToolsActivePort'),'utf8').split('\n')[0],'Chrome')
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json')).json()
  ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl)
  ws.onmessage=({data})=>{
    const r=JSON.parse(data)
    if(r.method==='Runtime.exceptionThrown') console.log('Renderer exception',r.params.exceptionDetails?.exception?.className)
    if(r.method==='Network.loadingFailed') console.log('Resource failed',r.params.type,r.params.errorText)
    if(r.id){
      const p=pending.get(r.id)
      pending.delete(r.id)
      if(r.error) p.reject(Error(r.error.message))
      else p.resolve(r.result)
    } else if(r.method==='Network.requestWillBeSent' && !['GET','HEAD','OPTIONS'].includes(r.params.request.method)) writes++
  }
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject})
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Page.bringToFront')
  await send('Network.setCacheDisabled',{cacheDisabled:false})
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  const sample='#examples .studio-demo-controls button',option='#examples .studio-case-options button'
  for (const width of [1440,390,320]) {
    const touch=width<500
    console.log('Checking viewport',width)
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,mobile:touch,deviceScaleFactor:1})
    await send('Emulation.setTouchEmulationEnabled',{enabled:touch})
    await visit(width===390?'/home':'/',sample)
    assert(await js(`(()=>{const d=document.querySelector('#examples .studio-demo-disclosure');return !!d?.offsetWidth && /illustrative/i.test(d.innerText)})()`),'visible disclosure '+width)
    const n=await js('document.querySelectorAll('+JSON.stringify(sample)+').length')
    assert(n>=3)
    const seen=new Set()
    for (let i=0;i<n;i++) {
      await choose(sample,i,touch)
      const question=await js('document.querySelector("#examples .studio-demo-question").innerText')
      assert(question&&!seen.has(question))
      seen.add(question)
      const count=await js('document.querySelectorAll('+JSON.stringify(option)+').length')
      assert(count>=2)
      const results=new Set()
      for(let j=1;j<=count;j++){
        await choose(option,j%count,touch)
        const verdict=await js('document.querySelector("#examples [role=status] strong").innerText')
        assert(verdict&&!results.has(verdict),'distinct conclusions')
        results.add(verdict)
        assert(await js('document.documentElement.scrollWidth<=innerWidth+1'),'overflow '+width)
      }
    }
    console.log('PASS samples='+n,'width='+width,touch?'touch':'keyboard','disclosure and distinct conclusions')
  }
  const paths=['/auth/login','/auth/signup','/auth/verify-email','/auth/forgot-password','/auth/reset-password','/onboarding','/app','/app/arena/new','/app/history','/app/saved','/app/settings','/pricing','/app/billing','/app/billing/manage','/app/billing/upgrade','/app/billing/invoices','/checkout/success','/checkout/failed','/checkout/cancelled','/checkout','/contact','/support']
  for(const path of paths){
    await visit(path,'.auth-box .auth-title')
    assert(await js(`document.querySelector('.auth-title').innerText==='Public preview' && document.querySelector('.auth-sub').innerText.includes('paused') && !document.querySelector('form, input, textarea')`),path)
  }
  assert.equal(writes,0)
  console.log('PASS paused routes='+paths.length,'browser writes=0')
} finally {
  ws?.close()
  child.kill()
  await sleep(300)
  rmSync(dir,{recursive:true,force:true,maxRetries:3})
}
