// Run from frontend with Node 24, Chrome and a matching ChromeDriver on PATH.
// No live backend, accounts, model calls, provider credentials or real clipboard.
import { build } from 'esbuild'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { fixture, wire } from './replay-fixture.js'

const before = process.argv.includes('--before')
const out = process.env.REPLAY_OUT || 'replay-evidence'
mkdirSync(out,{recursive:true})
const files = new Map([
  ['/replay.html',['text/html; charset=utf-8',readFileSync('.smoke/replay.html')]],
  ['/sangram-logo.png',['image/png',readFileSync('public/sangram-logo.png')]]
])
let responses=0
const server=createServer((req,res)=>{
  const path = new URL(req.url,'http://127.0.0.1').pathname
  if (req.method==='GET' && path==='/api/battles/luma/events') {
    responses++
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'})
    res.end(wire(fixture().events))
    return
  }
  if (!files.has(path)) { res.writeHead(404); res.end(); return }
  const [mime,body]=files.get(path)
  res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store'})
  res.end(body)
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+server.address().port
const port=Number(process.env.CHROMEDRIVER_PORT || 9515)
const driver=spawn('chromedriver',['--port='+port],{stdio:'inherit'})
let startupError,session
driver.on('error',e=>{startupError=e})
async function request(path,body,method=body?'POST':'GET') {
  const res=await fetch('http://127.0.0.1:'+port+path,{
    method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)
  })
  const {value}=await res.json()
  if(!res.ok) throw Error(value.message)
  return value
}
const evaluate=script=>request(session+'/execute/sync',{script,args:[]})
try {
  const result=await build({
    entryPoints:{app:'src/main.jsx','replay-browser':'.smoke/replay-browser.js'},
    bundle:true,minify:true,write:false,outdir:'replay-out',
    define:{'import.meta.env':JSON.stringify({VITE_API_BASE_URL:base,VITE_LOCAL_DEMO:'true',VITE_GOOGLE_CLIENT_ID:'mock-id'})}
  })
  for(const file of result.outputFiles) {
    const name=file.path.replaceAll('\\','/').split('/').pop()
    files.set('/'+name,[name.endsWith('.css')?'text/css':'text/javascript',file.contents])
  }
  for(let i=0;i<80;i++) {
    if(startupError) throw startupError
    try { await request('/status'); break } catch { await delay(100) }
  }
  const start=await request('/session',{capabilities:{alwaysMatch:{
    browserName:'chrome','goog:chromeOptions':{args:[
      '--headless=new','--window-size=1440,1240','--disable-background-networking','--disable-dev-shm-usage'
    ]}
  }}})
  session='/session/'+start.sessionId
  const modes=['burst','burst','burst']
  if(!before) modes.push('native','paced','pinned','duplicate','disconnect','navigation','failure','stored',
    'round=1','round=2','round=3','round=4')
  if(!before && process.argv.includes('--recovery')) modes.push('resume-before','resume-between','resume-synthesis')
  const results=[]
  for(const mode of modes) {
    await request(session+'/url',{url:base+'/replay.html?'+mode})
    let report
    for(let i=0;i<150 && !report;i++) {
      await delay(100)
      report=await evaluate("return document.querySelector('#report')?.dataset.result")
    }
    if(!report) {
      console.log(await evaluate('return document.body.innerText.slice(-1200)'))
      throw Error('No browser report for '+mode)
    }
    const row=JSON.parse(report)
    console.log('REPLAY',JSON.stringify(row))
    results.push(row)
    if(mode.startsWith('round=') && row.status==='PASS') {
      await delay(350)
      const visible=await evaluate(`return ['#studio-round-title','#report', '.debate-round-box'].every(s=>
        [...document.querySelectorAll(s)].every(el=>{
          const r=el.getBoundingClientRect()
          return r.height>0 && r.top>=0 && r.bottom<=innerHeight
        }))`)
      if(!visible) throw Error('Round or simulation label off screen')
      const jpeg=await request(session+'/goog/cdp/execute',{cmd:'Page.captureScreenshot',params:{format:'jpeg',quality:88}})
      writeFileSync(out+'/round-'+mode.at(-1)+'.jpg',Buffer.from(jpeg.data,'base64'))
    }
  }
  const phase=before?'before':'after'
  writeFileSync(out+'/'+phase+'.json',JSON.stringify({phase,chrome:start.capabilities.browserVersion,responses,results},null,2)+'\n')
  const broken=results.filter(row=>row.status!=='PASS'||row.creations||row.unknown.length)
  if(before && results.every(row=>row.status==='FAIL' && row.reviews[0]?.rows.map(x=>x.length).join()==='0,0,0,8'
      && row.creations===0 && !row.unknown.length)) {
    console.log('REPRODUCED 0,0,0,8 in all three bursts')
    process.exitCode=1
  } else if(before || broken.length || responses!==1) {
    throw Error('Unexpected result in '+phase+': '+broken.map(r=>r.mode).join(',')+', SSE responses '+responses)
  }
} finally {
  if(session) await request(session,undefined,'DELETE').catch(()=>{})
  driver.kill()
  server.close()
}
