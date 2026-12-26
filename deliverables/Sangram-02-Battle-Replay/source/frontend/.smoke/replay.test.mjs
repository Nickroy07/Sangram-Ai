// Run against trusted checkout files. Batch the page's state setters until flush().
import {readFileSync} from 'node:fs'
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const page=read('../src/pages/app/ArenaViewPage.jsx')
const api=read('../src/services/api.js')
const fixtureSource=read('./replay-fixture.js')
const {fixture,dispatch}=Function(fixtureSource+'\nreturn {fixture,dispatch}')()
const effect=page.slice(page.indexOf('  useEffect(() => {'),page.indexOf('  const saveToLibrary'))
const adapter=api.slice(api.indexOf('export function subscribeBattle')).replace('export function','function')
const check=(ok,msg)=>{if (!ok) throw Error(msg)}
let posts=0
async function mount(id,stored=false) {
  let source,cleanup,battle,error,queue=[],live
  class EventSource {
    constructor(){source=this;this.listeners={};this.closed=false}
    addEventListener(name,fn){this.listeners[name]=fn}
    close(){this.closed=true}
  }
  const env={id,attempt:0,apiBaseUrl:'',EventSource,useEffect:fn=>{cleanup=fn()},
    battlesApi:{get:async key=>{check(key===id,'GET id');return fixture(key)[stored?'completed':'initial']},
      create:()=>{posts++;throw Error('unexpected create')}},
    setBattle:v=>queue.push(v),setError:v=>{error=v},setLiveRound:v=>{live=v},
    setSelectedRound:()=>{},setSaved:()=>{},setSaving:()=>{}}
  Function(...Object.keys(env),adapter+'\n'+effect)(...Object.values(env))
  await Promise.resolve()
  function flush(){
    for(const op of queue) battle=typeof op==='function'?op(battle):op
    queue=[]
    return {battle,error,live}
  }
  flush()
  return {flush,source,cleanup,send:events=>dispatch(source,events)}
}
const {events,completed}=fixture()
let failures=0
for(let i=1;i<=3;i++){
  const run=await mount('luma')
  run.send(events)
  const {battle}=run.flush()
  const ids=[1,2,3,4].map(r=>battle.messages.filter(m=>m.round===r).map(m=>m.id))
  const ok=ids.every((row,i)=>row.join()===['luma-'+(i+1)+'A','luma-'+(i+1)+'B'].join())
  console.log('Burst',i,ok?'PASS':'FAIL',JSON.stringify(ids))
  if(!ok) failures++
  else {
    check(battle.messages.length===8 && completed.messages.every((m,i)=>Object.keys(m).every(k=>m[k]===battle.messages[i][k])),'stored parity')
    check(run.source.closed && battle.status==='completed' && battle.finalAnswer===completed.finalAnswer,'completion')
    run.source.onerror()
    check(!run.flush().error,'late error')
  }
  run.cleanup()
}
console.log('Battle creates',posts)
check(!failures,'wrong round in '+failures+' bursts')
const paced=await mount('luma')
for(const e of events){paced.send([e]);paced.flush()}
check(paced.flush().battle.messages.every((m,i)=>m.text===completed.messages[i].text && m.round===completed.messages[i].round),'paced')
const drop=await mount('luma')
drop.send(events.slice(0,14))
drop.source.onerror()
drop.send(events.slice(14))
check(drop.source.closed && drop.flush().error && drop.flush().battle.messages.length===3,'disconnect')
drop.cleanup()
const stored=await mount('luma',true)
check(!stored.source && stored.flush().battle.messages.length===8 && stored.flush().battle.agreement.score===null,'stored')
const old=await mount('old')
old.cleanup()
const other=await mount('lake')
old.send(events)
check(old.source.closed && !old.flush().battle.messages.length && !other.flush().battle.messages.length,'stale')
other.send([['battle.error',{message:'fixture failure'}],['battle.done',{battleId:'lake'}]])
check(other.source.closed && other.flush().error==='fixture failure' && other.flush().battle.status!=='completed','failure overwritten')
check(!posts,'unexpected battle creation')
console.log('PASS stored parity, paced chunks, disconnect, GET recovery, unmount, error then done. Battle creates',posts)
