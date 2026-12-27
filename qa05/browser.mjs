// Node 22 and installed Chrome only. Do not log page text, URLs, codes or request bodies.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { randomBytes } from 'node:crypto'

const [lane, widthArg, temp, output] = process.argv.slice(2)
const width = Number(widthArg)
const site = 'http://127.0.0.1:4175', api = 'http://127.0.0.1:8105'
const front = lane === 'isolation' ? 'http://127.0.0.1:4176' : site
const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', ['--headless=new', '--disable-background-networking',
  '--disable-dev-shm-usage', '--disable-sync', '--no-first-run', '--disable-extensions',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-default-apps',
  '--remote-debugging-port=0', '--user-data-dir=' + temp + '/profile', 'about:blank'], {stdio:'ignore'})
const log = (...a) => console.log('QA05',lane,width,...a)
const check = (ok,label) => { if (!ok) throw Error(label) }
const until = async (fn,label,ms=9500) => {
  const end = Date.now()+ms
  while (Date.now()<end) {
    try { if (await fn()) return } catch {}
    await delay(60)
  }
  throw Error(label)
}
let seq=0, socket, step='launch', failures=0, empty=false, retry=false, posts=0, blocked=0, networkAPI=0
const pending=new Map(), events=[], statuses=[]
const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++seq
  pending.set(id,{resolve,reject})
  socket.send(JSON.stringify({id,method,params}))
})
function handle({data}) {
  const {id,method,params:p,result,error}=JSON.parse(data)
  if(id) {
    const callback=pending.get(id)
    pending.delete(id)
    if(error) callback.reject(Error('Chrome command failed'))
    else callback.resolve(result)
    return
  }
  if(method==='Network.eventSourceMessageReceived') events.push(p.eventName)
  if(method==='Network.responseReceived' && p.response.url.startsWith(api+'/api/')) {
    statuses.push(p.response.status)
    if(p.type==='EventSource') {
      const headers=Object.fromEntries(Object.entries(p.response.headers).map(([k,v])=>[k.toLowerCase(),v]))
      if(headers['x-accel-buffering']==='no' && headers['cache-control']==='no-cache') events.push('headers')
    }
  }
  if(method!=='Fetch.requestPaused') return
  const {requestId,request}=p, u=new URL(request.url)
  const fire=(cmd,opts)=>send('Fetch.'+cmd,{requestId,...opts}).catch(()=>{failures++})
  if(u.origin!==front && u.origin!==api) {
    blocked++
    if(u.origin===api) networkAPI++
    return fire('failRequest',{errorReason:'BlockedByClient'})
  }
  if(u.origin===api) {
    networkAPI++
    if(request.method==='POST' && u.pathname==='/api/battles') posts++
    if(request.method==='GET' && ((empty && u.pathname==='/api/models') ||
       (retry && /^\/api\/battles\/[^/]+$/.test(u.pathname)))) {
      const unavailable=empty && u.pathname==='/api/models'
      return fire('fulfillRequest',{responseCode:unavailable?200:503,
        responseHeaders:[{name:'Content-Type',value:'application/json'},
          {name:'Access-Control-Allow-Origin',value:front},{name:'Access-Control-Allow-Credentials',value:'true'}],
        body:Buffer.from(unavailable?'[]':'{"message":"Fixture unavailable"}').toString('base64')})
    }
  }
  fire('continueRequest',{})
}

async function evaluate(fn,...args) {
  const expression='('+fn.toString()+')(...'+JSON.stringify(args)+')'
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
  if(r.exceptionDetails) throw Error('page expression failed')
  return r.result.value
}
const wait=(fn,label,...args)=>until(()=>evaluate(fn,...args),label)
const visible=s=>wait(s=>document.querySelector(s)?.getBoundingClientRect().width>0,'missing '+s,s)
async function go(path) {
  const old=await evaluate(()=>performance.timeOrigin)
  await send('Page.navigate',{url:front+path})
  await wait(t=>performance.timeOrigin!==t && document.readyState==='complete','navigation',old)
}
async function reload(){
  const old=await evaluate(()=>performance.timeOrigin)
  await send('Page.reload',{ignoreCache:true})
  await wait(t=>performance.timeOrigin!==t && document.readyState==='complete','reload',old)
}
async function click(s,i=0) {
  await wait((s,i)=>{
    const el=document.querySelectorAll(s)[i]
    return el && el.getBoundingClientRect().width>0 && !el.matches(':disabled')
  },'disabled or hidden '+s,s,i)
  await evaluate((s,i)=>document.querySelectorAll(s)[i].click(),s,i)
  await delay(65)
}
async function fill(s,v,i=0) {
  await visible(s)
  await evaluate((s,v,i)=>{
    const el=document.querySelectorAll(s)[i]
    el.focus()
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,v)
    el.dispatchEvent(new Event('input',{bubbles:true}))
  },s,v,i)
}
async function press(key) {
  for(const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',
    {type,key,code:key,windowsVirtualKeyCode:key==='Escape'?27:9})
}
async function shot(tag,scroll) {
  await evaluate(async s=>{
    await document.fonts.ready
    if(s) document.querySelector(s)?.scrollIntoView({block:'center'})
    else window.scrollTo(0,0)
  },scroll)
  await delay(260)
  const safe=await evaluate(()=>!document.querySelector('input[type=password],#verification-code') &&
    !/@|[0-9a-f]{8}-[0-9a-f]{4}-|[0-9]{6}/i.test(document.body.innerText))
  if(!safe) { log('REDACTION skipped',tag); return }
  const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:69})
  writeFileSync(output+'/'+new Date().toISOString().slice(0,10)+'-'+lane+'-'+width+'-'+tag+'.jpg',Buffer.from(data,'base64'))
}
async function observe(label,fn) {
  if(await fn()) log('PASS',label)
  else { log('FAIL',label); failures++ }
}
const password=randomBytes(18).toString('hex')+'A!'
const email=i=>'fictional'+i+'@example.org'
const questions=['क्या स्कूल में बगीचा बनाना चाहिए? 🌱','Should the town build a reading room?']
const context='पानी सीमित है • साझा योजना'
const deep=(i)=>'/app/arena/new?'+new URLSearchParams({q:questions[i],m1:'nemotron_lightning',m2:'gemma',
  ...(i===0?{context}:{})})
const submit='.aw-workspace button[type=submit]'
async function draft(i) {
  await visible('#debate-model-b')
  return evaluate((q,c)=>document.querySelector('#prompt-input').value===q &&
    document.querySelector('#context-input').value===c &&
    document.querySelector('#debate-model-a').value==='nemotron_lightning' &&
    document.querySelector('#debate-model-b').value==='gemma',questions[i],i?'':context)
}
async function signup(i) {
  step='guard'
  await go('/onboarding')
  await visible('a[href="/auth/signup"]')
  check(await evaluate(()=>location.pathname==='/auth/login'),'direct onboarding')
  step='signup'
  await go(deep(i))
  await click('a[href="/auth/signup"]')
  await visible('.auth-form')
  await observe('signup-fit',()=>evaluate(()=>[...document.querySelectorAll('.auth-form input,.auth-form button[type=submit]')].every(el=>{
    const r=el.getBoundingClientRect()
    return r.width>0 && r.left>=0 && r.right<=innerWidth+1
  })))
  await fill('input[type=text]','QA Example')
  await fill('input[type=email]',email(i))
  await fill('input[type=password]',password)
  await fill('input[type=password]',password,1)
  await click('input[type=checkbox]')
  await click('.auth-form button[type=submit]')
  step='verification'
  await visible('#verification-code')
  await reload()
  await visible('#verification-code')
  check(await evaluate(()=>!location.search),'draft in verification URL')
  await fill('#verification-code',readFileSync(temp+'/db/mail','utf8'))
  await click('.verify-form button[type=submit]')
  step='onboarding'
  await visible('.aw-setup input')
  await wait(()=>document.activeElement?.matches('.aw-setup h1'),'heading focus')
  await press('Tab')
  await wait(()=>document.activeElement?.matches('input[type=radio]'),'Tab to role')
  await click('.aw-setup .aw-primary')
  await visible('#debate-model-a')
  await click('.aw-setup .aw-primary')
  await visible('.aw-radio')
  await click('.aw-setup .aw-primary')
  step='draft'
  await visible('#prompt-input')
  await observe('signup-verify-refresh-role-focus-onboard-draft-'+i,()=>draft(i))
  if (width <= 768) {
    await observe('start-battle-unobscured',()=>evaluate(selector=>{
      const button = document.querySelector(selector)
      button.scrollIntoView({block:'nearest',behavior:'instant'})
      const r = button.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2)
      window.scrollTo({top:0,behavior:'instant'})
      return button.contains(hit)
    },submit))
  }
  check(await evaluate(()=>!localStorage.getItem('sangram_local_demo_v1') &&
    !/local simulation|local demo/i.test(document.body.innerText)), 'unexpected demo state')
}
async function workspace(i) {
  step='workspace'
  if(!i) {
    empty=true
    await go(deep(i))
    await visible('.aw-status button')
    check(await evaluate(s=>document.querySelector(s).disabled,submit),'empty pair submit')
    empty=false
    await click('.aw-status button')
    check(await draft(i),'catalog retry draft')
    log('PASS empty-disabled catalog-retry')
  }
  await click('.aw-swap')
  check(await evaluate(()=>document.querySelector('#debate-model-a').value==='gemma'),'swap')
  await click('.aw-swap')
  check(await draft(i),'swap back')
  await evaluate(()=>document.querySelector('[data-language-switch]').focus())
  for(const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',{type,key:' ',code:'Space',windowsVirtualKeyCode:32})
  await wait(()=>document.querySelector('.aw-workspace')?.lang==='hi','Hindi keyboard switch')
  check(await draft(i),'language draft and model order')
  await evaluate(()=>document.documentElement.style.fontSize='125%')
  await delay(150)
  check(await evaluate(()=>document.querySelector('[aria-live="polite"]') && document.documentElement.scrollWidth<=innerWidth+1),'Hindi text zoom')
  await evaluate(()=>document.documentElement.style.fontSize='')
  await click('[data-language-switch]')
  await wait(()=>document.querySelector('.aw-workspace')?.lang==='en','English keyboard switch')
  log('PASS Hindi keyboard draft and model order 125pct live region')
  await observe('workspace-fit',()=>evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
    [...document.querySelectorAll('.aw-model select,.aw-primary,#prompt-input')].every(e=>{
      const r=e.getBoundingClientRect()
      return r.width && r.left>=-1 && r.right<=innerWidth+1
    })))
  await observe('reduced-motion',()=>evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !document.getAnimations().some(a=>a.playState==='running' && a.effect.getTiming().iterations===Infinity)))
  if(width<=768) {
    const point=await evaluate(()=>{
      const {x,y,width,height}=document.querySelector('#dashboard-menu-toggle').getBoundingClientRect()
      return {x:x+width/2,y:y+height/2}
    })
    for(const type of ['mousePressed','mouseReleased'])
      await send('Input.dispatchMouseEvent',{...point,type,button:'left',clickCount:1})
    await wait(()=>document.querySelector('.aw-side.aw-open') &&
      getComputedStyle(document.querySelector('#dashboard-close-menu')).visibility==='visible','drawer visible')
    await delay(350)
    const drawerFocus=async mode=>{
      const focus=await evaluate(()=>{
        const el=document.activeElement
        if(el.id==='dashboard-close-menu') return 'close'
        if(el.id==='dashboard-menu-toggle') return 'trigger'
        if(el===document.body) return 'body'
        return el.closest('#workspace-nav')?'inside':'outside'
      })
      await observe('drawer-focus-'+mode+' active='+focus,()=>focus==='close')
    }
    await drawerFocus('pointer')
    if(!i && width===390) await shot('drawer')
    await press('Escape')
    await wait(()=>document.querySelector('#dashboard-menu-toggle').getAttribute('aria-expanded')==='false','Escape')
    await observe('Escape-restore-focus',()=>evaluate(()=>document.activeElement.id==='dashboard-menu-toggle'))
    await delay(350)
    await send('Input.dispatchKeyEvent',{type:'keyDown',code:'Enter',key:'Enter',windowsVirtualKeyCode:13,text:'\r'})
    await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Enter',key:'Enter',windowsVirtualKeyCode:13})
    await delay(500)
    const reopened=await evaluate(()=>!!document.querySelector('.aw-side.aw-open'))
    await observe('keyboard-open',()=>reopened)
    if(reopened) {
      await drawerFocus('keyboard')
      await press('Escape')
      await wait(()=>document.querySelector('#dashboard-menu-toggle').getAttribute('aria-expanded')==='false','keyboard Escape')
      await observe('keyboard-Escape-restore-focus',()=>evaluate(()=>document.activeElement.id==='dashboard-menu-toggle'))
    }
  }
  if(!i) await shot('arena')
}

async function rounds() {
  if(!await evaluate(()=>document.querySelector('details.studio-review, .studio-battle details')?.open))
    await click('.studio-battle details summary')
  const seen=new Set(), counts=[]
  for(let n=0;n<4;n++) {
    await click('.stage-step-btn',n)
    await wait(n=>document.querySelector('#studio-round-title')?.textContent.startsWith('Round '+(n+1)+' · 2 '),'round pair',n)
    const cards=await evaluate(()=>[...document.querySelectorAll('.debate-round-box')].map(a=>
      [a.dataset.messageId,a.dataset.speaker,a.querySelector('.round-speech-text').innerText]))
    check(cards.length===2 && cards.map(x=>x[1]).join('')==='AB','speaker order')
    for(const [id,,answer] of cards) {
      check(id && !seen.has(id) && answer.startsWith('Mock round '+(n+1)+','),'reply identity or round')
      seen.add(id)
    }
    counts.push(cards.length)
  }
  return {counts: counts.join(','), ids: [...seen]}
}
async function battle(i) {
  step='battle'
  const count=posts, cursor=events.length
  await evaluate(s=>{const el=document.querySelector(s); el.click(); el.click()},submit)
  // This step spans four round checkpoints and nine intercepted completions.
  // Keep ordinary UI checks short, but allow a slow local disk to finish the run.
  await until(() => evaluate(() => document.querySelector('#studio-synthesis-title')
    ?.getBoundingClientRect().width > 0), 'missing synthesis after battle', 30000)
  const path=await evaluate(()=>location.pathname)
  check(/^\/app\/arena\/[^/]+$/.test(path),'missing battle')
  const stream=events.slice(cursor)
  check(posts-count===1,'double submit')
  check(stream.filter(e=>e==='battle.message.done').length===8 && stream.filter(e=>e==='battle.final').length===1 &&
    stream.includes('battle.done') && stream.includes('headers'),'SSE events or proxy headers')
  check(await evaluate(()=>document.querySelectorAll('#studio-synthesis-title').length===1 &&
    document.body.innerText.split('Mock verdict:').length===2),'synthesis content')
  check(readFileSync(temp+'/db/calls','utf8').trim().split('\n').length===9*(i+1),'mock dispatch count')
  step='rounds'
  const original=await rounds()
  const beforeLanguage=posts
  await click('[data-language-switch]')
  await wait(()=>document.querySelector('#studio-round-title')?.innerText.includes('दौर 4'),'Hindi replay')
  await click('[data-language-switch]')
  await wait(()=>document.querySelector('#studio-round-title')?.innerText.includes('Round 4'),'English replay')
  check(JSON.stringify(original)===JSON.stringify(await rounds()) && posts===beforeLanguage,'language replay IDs')
  log('PASS replay language same round and eight stable replies')
  await observe('review-fit',()=>evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
    [...document.querySelectorAll('.debate-round-box')].every(e=>{
      const r=e.getBoundingClientRect(); return r.width && r.left>=-1 && r.right<=innerWidth+1
    })))
  if(!i && [390,1440].includes(width)) await shot('replay','#studio-round-title')
  step='save'
  await click('.synthesis-column button')
  await wait(()=>document.querySelector('.synthesis-column button')?.innerText.trim()==='Saved','save answer')
  step='reload'
  retry=true
  await reload()
  await visible('.arena-loading-screen button')
  retry=false
  await click('.arena-loading-screen button')
  await visible('#studio-synthesis-title')
  const restored=await rounds()
  check(JSON.stringify(restored)===JSON.stringify(original) && await evaluate(()=>location.pathname)===path,'refresh consistency')
  check(posts-count===1,'extra create after review')
  log('PASS', 'user='+i,'POSTs='+(posts-count),'rounds='+original.counts,'unique='+original.ids.length,'synthesis=1 save-refresh same-ids',
    'SSE=8 headers=ok calls=9 retry503=ok')
  return path
}
async function lists(i) {
  step='lists'
  for(const [path,s] of [['history','.history-page-view'],['saved','.saved-answers-view']]) {
    await go('/app/'+path)
    await wait((s,q)=>document.querySelector(s)?.innerText.includes(q),'own '+path,s,questions[i])
    check(await evaluate((s,q)=>!document.querySelector(s).innerText.includes(q),s,questions[1-i]),'foreign '+path)
  }
  log('PASS own-lists-only user='+i)
}
async function logout() {
  step='logout'
  if(width<=768) await click('#dashboard-menu-toggle')
  await click('button[aria-label="Sign out"]')
  await visible('a[href="/auth/signup"]')
  await go('/app/saved')
  await visible('a[href="/auth/signup"]')
}
async function returnUser() {
  step='return-login'
  await fill('input[type=email]',email(0))
  await fill('input[type=password]',password)
  await click('.auth-form-fields button[type=submit]')
  await visible('.saved-answers-view')
  await lists(0)
  await go('/onboarding')
  await visible('#prompt-input')
  log('PASS returning-user direct-onboarding-guard')
}
async function quota() {
  step='quota'
  await go(deep(0))
  check(await draft(0),'quota precondition')
  const count=posts
  await click(submit)
  await visible('.aw-warning')
  check(statuses.includes(429) && await draft(0) && posts===count+1 &&
    await evaluate(()=>document.querySelector('.aw-warning').textContent.includes('Your personal limit resets at')),'quota protection')
  check(readFileSync(temp+'/db/calls','utf8').trim().split('\n').length===9,'quota dispatch')
  await click('[data-language-switch]')
  await wait(()=>document.querySelector('.aw-warning')?.textContent.includes('आपकी सीमा'),'Hindi limit and retry')
  check(await draft(0) && posts===count+1,'translated quota draft')
  await click('[data-language-switch]')
  log('PASS Hindi quota no new dispatch')
  if(width===390) await shot('quota','.aw-warning')
  log('PASS real-429 draft-intact extra-dispatches=0')
}
async function run() {
  const file=temp+'/profile/DevToolsActivePort'
  await until(()=>existsSync(file),'Chrome did not start')
  const port=readFileSync(file,'utf8').split('\n')[0]
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json')).json()
  socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl)
  socket.onmessage=handle
  await new Promise(resolve=>{socket.onopen=resolve})
  await send('Page.enable')
  await send('Network.enable')
  await send('Network.setCacheDisabled',{cacheDisabled:true})
  await send('Fetch.enable',{patterns:[{urlPattern:'http*'}]})
  await send('Emulation.setDeviceMetricsOverride',{width,height:width<500?900:1000,deviceScaleFactor:1,mobile:width<500})
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  if(lane==='auth') {
    // Only the external identity widget and signature verifier are fixtures.
    await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+function(){
      let receive
      window.google={accounts:{id:{
        initialize:opts=>{receive=opts.callback},
        renderButton:el=>{
          const button=document.createElement('button')
          button.id='fake-gis'
          button.textContent='Mock Google'
          button.onclick=()=>receive({credential:'test-fixture-only'})
          el.append(button)
        }
      }}}
    }.toString()+')()'})
    step='mobile'
    await go('/auth/login')
    await click('.mobile-auth-btn')
    await visible('#mobile-login-number')
    await evaluate(()=>{
      const el=document.querySelector('.mobile-select')
      el.value='+1'
      el.dispatchEvent(new Event('change',{bubbles:true}))
    })
    await fill('#mobile-login-number','2025550142')
    await click('.mobile-otp-form button[type=submit]')
    await visible('#mobile-login-otp')
    await fill('#mobile-login-otp',readFileSync(temp+'/db/sms','utf8'))
    await click('.mobile-otp-form button[type=submit]')
    await visible('#prompt-input')
    log('PASS mock-mobile-login captured-SMS')
    await logout()
    step='google'
    await click('#fake-gis')
    await visible('.aw-setup input')
    log('PASS mock-google-login first-onboarding')
    return
  }
  if(lane==='isolation') {
    await go('/auth/login')
    await visible('input[type=email]')
    await until(()=>networkAPI>0,'production API missing')
    check(await evaluate(()=>!localStorage.getItem('sangram_local_demo_v1') &&
      !/local simulation|local demo/i.test(document.body.innerText)),'production demo enabled')
    log('PASS production-build-with-local-demo-mode uses-api')
    return
  }
  await signup(0)
  await workspace(0)
  const first=await battle(0)
  await lists(0)
  await quota()
  await logout()
  if(width===390) {
    await signup(1)
    await workspace(1)
    const second=await battle(1)
    check(first!==second,'shared identity')
    await lists(1)
    const denied=async path=>evaluate(async (api,path)=>(await fetch(api+'/api/battles/'+path.split('/').pop(),
      {credentials:'include'})).status,api,path)
    check([403,404].includes(await denied(first)),'second reads first')
    await logout()
    await returnUser()
    check([403,404].includes(await denied(second)),'first reads second')
    log('PASS two-users cross-read-denied-both-directions')
    step='private export'
    await go('/app/settings/profile')
    await visible('#data-controls')
    await evaluate(()=>{
      window.URL.createObjectURL=blob=>{
        blob.text().then(text=>{window.qaExport=JSON.parse(text)})
        return 'blob:fixture'
      }
      HTMLAnchorElement.prototype.click=function(){}
      document.querySelector('#data-controls').parentElement.querySelector('button').click()
    })
    await wait((own,other)=>window.qaExport?.saved?.length===1 && window.qaExport.saved[0].question===own &&
      window.qaExport.messages.length===8 && !JSON.stringify(window.qaExport).includes(other),
      'workspace export ownership',questions[0],questions[1])
    log('PASS private export one saved answer and eight owner replies')
    step='decision journal'
    await go('/app/war-room')
    await visible('.war-room-view article button')
    await click('.war-room-view article button')
    await fill('input[name=decision]','Compare the two options')
    await fill('input[name=review]','2026-01-01')
    await fill('textarea[name=outcome]','Checked at review')
    await click('.war-room-view article form button')
    await wait(()=>document.body.innerText.includes('Review due'),'journal saved')
    await reload()
    await wait(()=>document.body.innerText.includes('Checked at review'),'journal after refresh')
    log('PASS journal edit and refresh')
    step='example comparison'
    const beforeSamples=posts
    await go('/home')
    await click('.studio-decision-interactive .studio-demo-controls button',2)
    await wait(()=>document.querySelectorAll('.studio-decision-interactive .studio-case-options button').length===3,'research cases')
    const example=()=>evaluate(()=>[document.querySelector('.studio-decision-interactive .studio-decision-result strong')?.innerText,
      document.querySelector('.studio-decision-interactive .studio-decision-result p')?.innerText])
    const initialExample=await example()
    await click('.studio-decision-interactive .studio-case-options button',1)
    await wait(()=>document.querySelectorAll('.studio-decision-interactive .studio-case-options button')[1].getAttribute('aria-pressed')==='true','second research case')
    const other=await example()
    await click('.studio-decision-interactive .studio-case-options button',2)
    await wait(()=>document.querySelectorAll('.studio-decision-interactive .studio-case-options button')[2].getAttribute('aria-pressed')==='true','third research case')
    const finalExample=await example()
    check(initialExample[0]!==other[0] && initialExample[1]!==other[1] && other[0]===finalExample[0] &&
      other[1]!==finalExample[1] && posts===beforeSamples,'example comparison')
    log('PASS example changed and unchanged outcomes with different rationales')
  } else await returnUser()
}
try {
  await run()
} catch(e) {
  log('FAIL',step, String(e.message).replace(/[^a-zA-Z0-9 .#_-]/g,'').slice(0,65),
    'posts='+posts,'status='+statuses.slice(-8).join(','),'events='+events.length)
  failures++
} finally {
  if(existsSync(temp+'/db/blocked')) failures++
  log('END','failures='+failures,'external-blocked='+blocked,'api-requests='+networkAPI)
  socket?.close()
  chrome.kill()
  process.exitCode=failures?1:0
}
