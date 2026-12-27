import {fixture, dispatch} from './replay-fixture.js'
// Load before the app. Only fictional data, with CSP permitting only loopback requests.
;(() => {
  const mode = location.search.slice(1) || 'burst'
  const report = document.querySelector('#report')
  const streams = [], gets = [], saves = [], unknown = []
  let creations = 0, copied, stored = mode === 'stored'
  const {events,completed} = fixture()
  const answer = completed.finalAnswer
  const evidence = {mode, reviews:[], gets, unknown}
  function finish(status, message) {
    note(message)
    report.dataset.result = JSON.stringify({...evidence,status,message,creations,saves:saves.length})
  }
  const note = s => { report.textContent = 'Simulated data · '+mode+' · '+s+' · POST /api/battles = '+creations }
  const check = (ok,why) => { if (!ok) throw Error(why) }
  const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms))
  const $ = s => document.querySelector(s)
  const all = s => Array.from(document.querySelectorAll(s))
  const btn = name => all('button').find(b=>b.textContent.trim()===name)
  async function wait(fn,label) {
    for (let i=0;i<300;i++) {
      const value=fn()
      if (value) return value
      await sleep(25)
    }
    throw Error('Timeout '+label)
  }
  const go = id => {
    history.pushState({},'', '/app/arena/'+id)
    dispatchEvent(new PopStateEvent('popstate'))
  }
  history.replaceState(null,'','/app/arena/luma')
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>{copied=s}}})
  window.fetch = async (url,opts={}) => {
    const p = new URL(url,location.href).pathname
    const method = opts.method || 'GET'
    if (p==='/api/battles' && method==='POST') creations++
    if (p==='/api/saved' && method==='POST') {
      saves.push(JSON.parse(opts.body))
      return Response.json({id:'save-1'})
    }
    if (method==='GET') {
      if (p==='/api/users/me/profile') return Response.json({id:'fiction',name:'Asha',email:'asha@example.org',
        email_verified:true,onboarding_completed:true,tier:'free',preferences:{}})
      if (p==='/api/auth/config') return Response.json({google_enabled:false,sms_enabled:false})
      if (p==='/api/saved') return Response.json({items:[]})
      if (p==='/api/battles') return Response.json({items:['luma','lake'].map(id=>({id,title:fixture(id).initial.question,
        date:'2026-12-25',models:['ember','nemotron'],status:'completed',summary:answer})),total:2})
      if (/^\/api\/battles\/(luma|lake)$/.test(p)) {
        const id=p.split('/').pop()
        gets.push(id)
        return Response.json(fixture(id)[stored || id==='lake'?'completed':'initial'])
      }
    }
    unknown.push(method+' '+p)
    return Response.json({message:'Unexpected request'},400)
  }
  const NativeSource = window.EventSource
  if (mode === 'native') {
    window.EventSource = class extends NativeSource {
      constructor(url, options) {
        super(url,options)
        streams.push(this)
      }
    }
  } else window.EventSource = class {
    constructor(url) {
      this.listeners={}
      this.closed=false
      this.url=url
      streams.push(this)
      // Deliver every frame in one turn, before React flushes the initial state.
      if (mode==='burst') queueMicrotask(()=>this.send(events))
    }
    addEventListener(name,fn) { this.listeners[name]=fn }
    close() { this.closed=true }
    send(batch) { dispatch(this,batch) } // Exercise queued deliveries even after close.
  }
  const selected = r => all('.stage-step-btn')[r-1]?.getAttribute('aria-pressed')==='true'
  async function select(r) {
    all('.stage-step-btn')[r-1].click()
    await wait(()=>selected(r),'round '+r)
    await sleep(40)
  }
  async function review(id) {
    await wait(()=>$('.verdict-text-box p')?.textContent===answer,'recommendation')
    check(!$('.synthesis-column').textContent.includes('Agreement score'),'invented score')
    const details=$('.studio-battle details')
    if (!details.open) details.querySelector('summary').click()
    const rows=[], errors=[]
    for (let r=1;r<=4;r++) {
      await select(r)
      const expected=fixture(id).completed.messages
      const cards=all('.debate-round-box')
      const ids=cards.map((card,j)=>{
        const body=card.querySelector('.round-speech-text').textContent
        const m=expected[(r-1)*2+j]
        const actual=card.dataset.messageId || expected.find(x=>x.text===body)?.id
        if (!m || actual!==m.id || body!==m.text || !card.textContent.includes(m.modelName) ||
          !card.textContent.includes(m.stageLabel) || (m.challenges && !card.textContent.includes(m.challenges)) ||
          (card.dataset.speaker && card.dataset.speaker!==m.speaker)) errors.push(r)
        return actual
      })
      rows.push(ids)
    }
    evidence.reviews.push({id, rows})
    console.log(mode,id,JSON.stringify(rows))
    note(JSON.stringify(rows))
    check(!errors.length && rows.every(row=>row.length===2),'rounds '+JSON.stringify(rows))
    return JSON.stringify(rows)
  }
  async function run() {
    note('running')
    if (!stored) {
      const source=await wait(()=>streams.at(-1),'stream')
      check(source.url.endsWith('/api/battles/luma/events'),'wrong stream')
      if (mode==='native' || mode==='burst') {
        await wait(()=>$('.verdict-text-box'),'burst completion')
        check(mode==='native' ? source.readyState===NativeSource.CLOSED : source.closed,'stream not closed')
      } else if (mode==='duplicate') {
        source.send([...events.slice(0,5),...events.slice(1)])
      } else if (mode==='pinned') {
        source.send(events.slice(0,19))
        await wait(()=>selected(3),'round three')
        await select(1)
        source.send(events.slice(19))
        await wait(()=>$('.verdict-text-box'),'completed while pinned')
        check(selected(1) && $('.studio-battle details').open,'lost review on completion')
      } else if (mode==='paced') {
        for (let i=0;i<events.length;i++) {
          source.send([events[i]])
          await sleep(50)
          if (i===18) await select(1)
          if (i===28) {
            check(selected(1) && $('.round-speech-text').textContent===completed.messages[0].text,'lost pinned round')
            $('.studio-follow-live').click()
            await wait(()=>selected(4),'Follow live')
          }
        }
      } else if (mode==='failure') {
        source.send([['battle.error',{message:'Fictional failure'}],events.at(-1)])
        await wait(()=>all('[role=alert]').some(el=>el.textContent==='Fictional failure'),'failure')
        check(source.closed && !$('.synthesis-column'),'done erased error')
        return
      } else if (mode.startsWith('resume-')) {
        const cut = {'resume-before':1, 'resume-between':5, 'resume-synthesis':events.length-2}[mode]
        const count = gets.length
        const timings = []
        let current = source
        for (let i=0; i<2; i++) {
          current.send(events.slice(0,cut))
          await sleep(45)
          const old=current
          old.onerror()
          await wait(()=>btn('Reload this battle'),'reconnect button')
          check(old.closed,'disconnected source remained open')
          const start=performance.now()
          btn('Reload this battle').click()
          current=await wait(()=>streams.at(-1)!==old && streams.at(-1),'new stream')
          timings.push(Math.round(performance.now()-start))
          check(current.url.endsWith('/api/battles/luma/events'),'reconnect switched battle')
          old.send(events.slice(cut))
          old.onerror()
          await sleep(30)
          check(!$('.synthesis-column') && !$('.arena-loading-screen'),'late frame escaped')
        }
        check(gets.length===count+2 && gets.slice(-2).every(id=>id==='luma'),'extra reconnect request')
        const finalStart=performance.now()
        current.send(events)
        await wait(()=>$('.verdict-text-box'),'recovered answer')
        evidence.verdictMs=Math.round(performance.now()-finalStart)
        evidence.reconnectMs=timings
        await review('luma')
        check(current.closed && all('.synthesis-column').length===1,'duplicate final')
        go('lake')
        await wait(()=>$('.war-room-heading')?.textContent===fixture('lake').initial.question,'route change')
        for(const stale of streams) { stale.send(events); stale.onerror() }
        await review('lake')
        check(all('.synthesis-column').length===1 && gets.at(-1)==='lake','route contamination')
        return
      } else if (mode==='disconnect') {
        source.send(events.slice(0,14))
        await wait(()=>selected(2),'round two')
        const count=gets.length
        source.onerror()
        await wait(()=>btn('Reload this battle'),'reload')
        check(source.closed,'not closed')
        stored=true
        btn('Reload this battle').click()
        await wait(()=>$('.verdict-text-box'),'same battle')
        source.send(events.slice(14))
        source.onerror()
        check(gets.length===count+1 && gets.at(-1)==='luma','extra GET')
      } else if (mode==='navigation') {
        source.send(events.slice(0,10))
        go('lake')
        await wait(()=>$('.war-room-heading')?.textContent===fixture('lake').initial.question,'second battle')
        check(source.closed,'old stream open')
        source.send(events.slice(10))
        source.onerror()
        await review('lake')
        stored=true
        $('a[href="/app/history"]').click()
        const link=await wait(()=>$('.history-row-item a[href="/app/arena/luma"]'),'History')
        link.click()
      } else {
        source.send(events)
        await wait(()=>$('.verdict-text-box'),'burst completion')
        check(source.closed,'completion left stream open')
      }
    }
    const rows=await review('luma')
    if (mode==='stored') {
      const draft=btn('Clear draft').closest('details')
      draft.open=true
      const fields=draft.querySelectorAll('textarea')
      const edit=(field,value)=>{
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,value)
        field.dispatchEvent(new Event('input',{bubbles:true}))
      }
      edit(fields[0],'A different assumption')
      edit(fields[1],answer)
      await wait(()=>draft.innerText.includes('unchanged'),'unchanged alternative')
      edit(fields[1],'Another answer')
      await wait(()=>draft.innerText.includes('different wording'),'changed alternative')
      check($('.verdict-text-box p').textContent===answer,'overwrote original')
      btn('Clear draft').click()
      await wait(()=>!fields[0].value && !fields[1].value,'clear draft')
      const targets=all('[data-review-id]')
      check(new Set(targets.map(b=>b.dataset.reviewId)).size===8,'missing transcript targets')
      for (const button of targets) {
        button.closest('details').open=true
        button.click()
        await wait(()=>document.activeElement?.dataset.messageId===button.dataset.reviewId,'source target')
        const m=completed.messages.find(m=>m.id===button.dataset.reviewId)
        check(selected(m.round) && document.activeElement.dataset.speaker===m.speaker,'wrong speaker or round')
      }
      evidence.reviewLinks=targets.length
    }
    if (/^round=[1-4]$/.test(mode)) {
      await select(Number(mode.at(-1)))
      $('#studio-round-title').scrollIntoView({block:'center'})
      return
    }
    if (mode==='burst') {
      stored=true
      go('lake')
      await wait(()=>$('.war-room-heading')?.textContent===fixture('lake').initial.question,'switch')
      go('luma')
      await wait(()=>$('.war-room-heading')?.textContent===fixture('luma').initial.question,'stored GET')
      check(rows===await review('luma'),'stored mismatch')
    }
    btn('Copy recommendation').click()
    await wait(()=>copied===answer,'copy')
    btn('Save answer').click()
    await wait(()=>btn('Saved'),'save')
    check(saves.length===1 && saves[0].battleId==='luma' && saves[0].finalAnswer===answer,'save payload')
  }
  window.addEventListener('load',()=>run().then(()=>{
    check(creations===0 && !unknown.length,'unexpected requests '+unknown.join())
    check(report.textContent.includes('Simulated') && report.offsetWidth > 0,'missing simulation label')
    finish('PASS','PASS')
  }).catch(e=>finish('FAIL','FAIL '+e.message)))
})()
