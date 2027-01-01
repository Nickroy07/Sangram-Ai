import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Swords,SquarePen,FolderOpen,PanelLeft,Search,Settings2,Command,MessageSquare,ArrowUp,
  Paperclip,ArrowLeftRight,ChevronDown,ArrowUpRight,Copy,Download,FileText,PanelRight,
  Pencil,Trash2,RefreshCw,Square,FlaskConical,ArrowRight,Scale,CodeXml,ChartNoAxesCombined,UserRound,
  Circle,ChevronRight,ShieldCheck,CheckCircle2,LockKeyhole,X,Orbit,Compass,Layers3} from 'lucide-react'
import {openingComparison} from '../../frontend/src/components/comparisonData.js'
import {examples,stages,contextFor,exportChat} from './battle.cjs'
import {Mark} from './Brand'
import {AccountPanel,Projects,Settings,Modal,Preview} from './Panels'
import './workspace.css'

const api=window.sangram
type Page = Mode|'projects'
type Dialog = 'palette'|'settings'|'account'|'rename'|'delete'|'erase'|'export'|'preview'|'welcome'|'review'|null
const defaults:Preferences={theme:'dark',history:true,collapsed:false,chats:[],welcomed:false}
const symbol=[Scale,ChartNoAxesCombined,CodeXml]
const persona=[Orbit,Compass,Layers3]
const unique=()=>crypto.randomUUID()
const titles={review:'Review your battle',palette:'Quick commands',account:'Account & plan',settings:'Settings',rename:'Rename conversation',delete:'Delete conversation?',erase:'Turn off history?',export:'Export conversation',preview:'Review attachment',welcome:'Welcome to Sangram AI'}
const labels={chat:'New chat',arena:'Arena',projects:'Projects'}
const errorMessage='This action could not be completed. Try again or check your permissions.'
function ModelIcon({name}:{name:string}) {
  const n=['GPT-OSS 120B','GPT-OSS 20B','Qwen3.8 27B'].indexOf(name)
  const Icon=persona[n]||ShieldCheck
  return <span className={'portrait tone'+n}><Icon/></span>
}
function App(){
  const [ready,setReady]=useState(false)
  const [secure,setSecure]=useState(false)
  const [version,setVersion]=useState('')
  const [pref,setPref]=useState(defaults)
  const [page,setPage]=useState<Page>('arena')
  const [mode,setMode]=useState<Mode>('arena')
  const [draft,setDraft]=useState('')
  const [files,setFiles]=useState<Attachment[]>([])
  const [history,setHistory]=useState<Chat[]>([])
  const [id,setId]=useState('')
  const [pair,setPair]=useState<string[]>([])
  const [dialog,setDialog]=useState<Dialog>(null)
  const [title,setTitle]=useState('')
  const [notice,setNotice]=useState('')
  const [query,setQuery]=useState('')
  const [online,setOnline]=useState(navigator.onLine)
  const [account,setAccount]=useState<Account>({state:'guest'})
  const [waiting,setWaiting]=useState(false)
  const [preview,setPreview]=useState<Attachment|null>(null)
  const [folder,setFolder]=useState<Folder|null>(null)
  const [trail,setTrail]=useState<{id:string|null,name:string}[]>([])
  const [inspect,setInspect]=useState(false)
  const [running,setRunning]=useState(false)
  const editor=useRef<HTMLTextAreaElement>(null)
  const transcript=useRef<HTMLDivElement>(null)
  const scroll=useRef(true)
  const area=useRef<HTMLDivElement>(null)
  const counter=useRef<number>()
  const current=history.find(c=>c.id===id)
  const last=current?.turns.at(-1)
  const question=current?.turns.findLast(t=>t.author==='You')
  const turnStart=question?current!.turns.lastIndexOf(question):0
  const recent=current?.turns.slice(turnStart+1)||[]
  const sidebar=pref.collapsed
  const panel=page==='arena'&&current&&inspect
  const notify=(s:string)=>{setNotice(s);window.clearTimeout(counter.current);counter.current=window.setTimeout(()=>setNotice(''),4100)}
  const update=(p:Partial<Preferences>)=>setPref(prev=>({...prev,...p}))
  const [models,setModels]=useState<Model[]>([])
  const [catalogStatus,setCatalogStatus]=useState('loading')
  const [capacity,setCapacity]=useState<Capacity|null>(null)
  const [consent,setConsent]=useState(false)
  const [smoke,setSmoke]=useState(false)
  const [starting,setStarting]=useState(false)
  const [pollKey,setPollKey]=useState(0)
  const [now,setNow]=useState(Date.now())
  const [retryAt,setRetryAt]=useState(0)
  const requestKey=useRef({draft:'',value:''})
  const control=useRef(false)
  const signedIn=!!account.profile
  const selected=pair.map(id=>models.find(m=>m.id===id))
  const cloud=signedIn&&account.freeArena===true
  const context=contextFor(files)
  const bytes=new TextEncoder().encode(draft.trim()+context).length
  const valid=bytes<=1600&&Array.from(draft.trim()).length>=10&&!!selected[0]&&!!selected[1]&&pair[0]!==pair[1]
  const canStart=cloud&&!!capacity&&!capacity.reason&&capacity.accountRemaining>0&&capacity.siteRemaining>0
  const wait=Math.max(0,Math.ceil((retryAt-now)/1000))
  const timeLeft=wait>=3600?Math.ceil(wait/3600)+'h':wait>=60?Math.ceil(wait/60)+'m':wait+'s'
  const capLabel=capacity?.reason?({busy:'Arena busy',shared:'Daily community limit',account:'Daily account limit',cooldown:'Cooling down'}[capacity.reason]||'Please wait')+' · '+timeLeft:
    capacity?capacity.accountRemaining+' of '+capacity.accountLimit+' left · 24h':cloud?'Check quota':signedIn?'Cloud paused':'Google sign-in required'
  const errorText=(state:string)=>({expired:'Sign in again to continue.',held:'This free route is unavailable. Refresh the model list.',limited:'The free limit was reached. Refresh your quota.',invalid:'Check your question and selected models.',busy:'A battle is already starting.'}[state]||'Could not reach Sangram AI. Check your connection.')
  async function catalog(){
    setCatalogStatus('loading')
    try{
      const r=await api.arena('catalog')
      const choices=r.models||[]
      setModels(choices)
      setCatalogStatus(choices.length>1?'ready':'unavailable')
      setPair(old=>old.length===2&&old.every(id=>choices.some(m=>m.id===id))?old:choices.slice(0,2).map(m=>m.id))
    }catch{setModels([]);setCatalogStatus('unavailable')}
  }
  const inFlight=useRef(false)
  const profileRef=useRef<string|null>(null)
  async function refreshCapacity(){
    const owner=profileRef.current
    if(!owner)return
    try{
      const r=await api.arena('capacity')
      if(owner!==profileRef.current)return
      if(r.state==='ok'){
        setCapacity(r as Capacity);setNow(Date.now());setRetryAt(Date.now()+(r.retryIn||0)*1000)
      }else{
        setCapacity(null)
        if(r.state==='expired')void check('status')
        else notify(errorText(r.state))
      }
    }catch{setCapacity(null);notify(errorMessage)}
  }
  async function check(action:'status'|'pair'|'logout'|'exchange'){
    if(inFlight.current||control.current||running)return
    inFlight.current=true
    setWaiting(true)
    try{
      const next=await api.account(action)
      if(next.state==='connected'&&!next.profile)throw Error('profile')
      const owner=next.profile||null
      if(profileRef.current!==owner){
        const switched=!!profileRef.current
        profileRef.current=owner
        setHistory(next.workspace?.chats||[])
        setPref(p=>next.workspace?{...next.workspace,chats:[]}:{...defaults,theme:p.theme})
        setSecure(next.secure===true)
        setId('');setPage('arena');setCapacity(null);setInspect(false);setConsent(false)
        if(switched){setDraft('');setFiles([]);requestKey.current={draft:'',value:''}}
        setFolder(null);setTrail([]);setPreview(null)
      }
      setAccount({...next,workspace:undefined})
      if(next.state==='connected'){
        if(action==='exchange'){close();notify('Google account connected')}
        if(next.freeArena)void refreshCapacity()
      }
      if(action==='logout')close()
    }catch{notify('Account service unavailable. Try again.')}
    finally{inFlight.current=false;setWaiting(false)}
  }
  useEffect(()=>{
    api.init().then(info=>{
      setSecure(info.secure);setVersion(info.version);setSmoke(info.smoke)
      if(info.state)setPref({...info.state,chats:[]})
      setReady(true)
      if(!info.secure)notify('Secure storage is locked. History will stay in this session.')
      if(!info.smoke)void check('status')
    }).catch(()=>{setReady(true);notify('Storage unavailable. Using a temporary session.')})
    void catalog()
    const sync=()=>{setOnline(navigator.onLine);if(navigator.onLine){void catalog();void check('status')}}
    window.addEventListener('offline',sync);window.addEventListener('online',sync)
    return ()=>{window.removeEventListener('offline',sync);window.removeEventListener('online',sync)}
  },[])
  useEffect(()=>{
    if(account.state!=='pending'||dialog!=='account')return
    const interval=setInterval(()=>void check('exchange'),4500)
    return ()=>clearInterval(interval)
  },[account.state,dialog])
  useEffect(()=>{
    if(!signedIn||running||dialog)return
    const interval=setInterval(()=>{if(!document.hidden)void check('status')},120000)
    return ()=>clearInterval(interval)
  },[signedIn,running,dialog])
  useEffect(()=>{
    if(!capacity?.reason||running||!signedIn)return
    const interval=setInterval(()=>{
      setNow(Date.now())
      if(Date.now()>=retryAt){clearInterval(interval);void refreshCapacity()}
    },1000)
    return ()=>clearInterval(interval)
  },[capacity,retryAt,running,signedIn])
  useEffect(()=>{
    if(!smoke||catalogStatus==='loading'||!ready||signedIn)return
    let valid=true
    document.fonts.ready.then(async()=>{
      await Promise.all(Array.from(document.images,img=>img.decode().catch(()=>{})))
      await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))
      if(valid)await api.snapshot('arena')
    }).catch(()=>notify(errorMessage))
    return ()=>{valid=false}
  },[smoke,catalogStatus,ready,signedIn])
  useEffect(()=>{
    document.documentElement.dataset.theme=pref.theme
    api.appearance(pref.theme).catch(()=>{})
  },[pref.theme])
  useEffect(()=>{
    if(!ready||!secure)return
    api.persist({...pref,chats:pref.history?history:[]},account.profile||null).catch(()=>notify('Could not save history. Export important work before closing.'))
  },[pref,history,ready,secure,account.profile])
  useEffect(()=>{
    if(transcript.current&&scroll.current)transcript.current.scrollTop=transcript.current.scrollHeight
  },[history,id,page])
  function close(){if(control.current)return;setDialog(null);setPreview(null);setQuery('')}
  function reset(p:Mode) {
    if(running)return
    setId('');setDraft('');setFiles([]);setMode(p);setPage(p);setInspect(false);close()
    requestAnimationFrame(()=>editor.current?.focus())
  }
  function load(c:Chat) {
    if(running)return
    setPage(c.mode);setMode(c.mode);setId(c.id);setFiles([]);setDraft('');setInspect(c.mode==='arena');close()
    const choices=c.turns.filter(t=>t.round===1).map(t=>models.find(m=>m.name===t.author)?.id)
    if(choices.length===2&&choices[0]&&choices[1])setPair([choices[0],choices[1]])
    scroll.current=true
  }
  function openPalette(){setQuery('');setDialog('palette')}
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!dialog&&running)void stop()
      if(!e.ctrlKey || dialog)return
      switch(e.key.toLowerCase()){
        case 'k':e.preventDefault();openPalette();break
        case 'n':e.preventDefault();reset('arena');break
        case ',':e.preventDefault();setDialog('settings');break
        case 'b':e.preventDefault();update({collapsed:!sidebar});break
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  function attach(f:Attachment) {
    if(files.length>=6 || files.some(file=>file.name===f.name))return notify('Use up to six files with distinct names.')
    setFiles(prev=>[...prev,f]);close();setPage(mode);requestAnimationFrame(()=>editor.current?.focus())
  }
  async function choose() {
    try{const file=await api.attachment();if(file){setPreview(file);setDialog('preview')}}
    catch{notify('Attachment blocked. Use non-sensitive plain text up to 192 KB.')}
  }
  function review(){
    if(running||control.current||page==='projects'||waiting)return
    if(!signedIn){setDialog('account');if(account.state!=='pending')void check('pair');return}
    if(!cloud||!capacity){void check('status');setDialog('account');return}
    if(!canStart){void refreshCapacity();return notify(capLabel)}
    if(!valid)return notify('Choose two models and use at least 10 characters, within 1,600 bytes total.')
    if(history.length>=100)return notify('Local history is full. Export and remove an older battle first.')
    setConsent(false);setDialog('review')
  }
  async function submit(){
    if(!consent||dialog!=='review'||!valid||!canStart||control.current||waiting)return
    const prompt=draft.trim()
    const payload={question:prompt,context,modelA:pair[0],modelB:pair[1],consent:'groq-v1'}
    const fingerprint=JSON.stringify(payload)
    if(requestKey.current.draft!==fingerprint)requestKey.current={draft:fingerprint,value:unique()}
    control.current=true;setStarting(true)
    try{
      const r=await api.arena('start',{...payload,clientBattleId:requestKey.current.value})
      if(r.state!=='ok'||!r.id){
        setDialog(null)
        notify(r.state==='offline'?'Start unconfirmed. Check online history. Retrying the same draft reuses the request ID.':errorText(r.state))
        if(r.state==='limited')void refreshCapacity()
        if(r.state==='held')void catalog()
        if(r.state==='expired'){control.current=false;void check('status')}
        return
      }
      const entry:Chat={id:r.id,title:prompt.slice(0,68),mode:'arena',updated:Date.now(),
        turns:[{author:'You',text:prompt,round:0,files:files.map(f=>f.name)}]}
      setHistory(prev=>[entry,...prev.filter(c=>c.id!==entry.id)])
      requestKey.current={draft:'',value:''}
      setId(entry.id);setFiles([]);setDraft('');setConsent(false);setInspect(true)
      setCapacity(null);scroll.current=true;setRunning(true);setPollKey(n=>n+1);setDialog(null)
    }catch{notify('Start unconfirmed. Check your online history before changing the draft.')}
    finally{setStarting(false);control.current=false}
  }
  const [stopping,setStopping]=useState(false)
  async function stop(){
    if(!running||stopping||!id)return
    setStopping(true)
    try{
      const r=await api.arena('cancel',id)
      if(r.state!=='ok')notify('Cancellation unconfirmed. The battle may continue online.')
      else setPollKey(n=>n+1)
    }catch{notify(errorMessage)}finally{setStopping(false)}
  }
  useEffect(()=>{
    if(!running||!id)return
    let live=true,timer:number,failures=0
    const deadline=Date.now()+12*60*1000
    async function poll(){
      const r:ArenaResponse=await api.arena('read',id).catch(()=>({state:'offline'}))
      if(!live)return
      if(r.state==='ok'&&r.messages){
        failures=0
        const result=[...r.messages]
        const failed=r.status==='failed'
        if(failed)result.push({author:'System',round:0,text:'Battle failed or was stopped. This attempt counts toward your free limit.',files:[]})
        setHistory(prev=>prev.map(c=>c.id===id?{...c,turns:[c.turns[0],...result]}:c))
        if(failed||r.status==='completed'){
          setRunning(false);void refreshCapacity();void catalog();return
        }
      }else if(r.state==='expired'){
        setRunning(false);setDialog('account');notify('Reconnect with Google to check the result.');return
      }else if(++failures>=3){
        setRunning(false);notify('Connection interrupted. Check the result again without starting another battle.');return
      }
      if(Date.now()>deadline){setRunning(false);notify('No final result yet. Check again later.');return}
      timer=window.setTimeout(poll,failures?7500:3500)
    }
    void poll()
    return ()=>{live=false;clearTimeout(timer)}
  },[id,running,pollKey])
  const swap=(i:number,next:string)=>setPair(previous=>previous[1-i]===next?[...previous].reverse():previous.map((m,k)=>k===i?next:m))
  async function save(format:'txt'|'md') {
    if(!current)return
    try{if(await api.export(exportChat(current,format),format)){notify('Conversation exported');close()}}
    catch{notify('Use a new file name in a writable local folder.')}
  }
  function resize(el:HTMLElement,side:string,value:number){
    const width=Math.min(side==='left'?310:395,Math.max(side==='left'?195:225,value))
    el.style.setProperty('--'+side,width+'px')
  }
  function grip(side:string){
    return <div className={'grip '+side} role="separator" aria-label={'Resize '+side+' panel'} aria-orientation="vertical" tabIndex={0}
      onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)&&area.current)resize(area.current,side,side==='left'?e.clientX:window.innerWidth-e.clientX)}}
      onKeyDown={e=>{
        if(!['ArrowLeft','ArrowRight'].includes(e.key)||!area.current)return
        const x=e.currentTarget.getBoundingClientRect().x+(e.key==='ArrowLeft'?-12:12)
        resize(area.current,side,side==='left'?x:window.innerWidth-x)
      }}/>
  }
  const actions:[string,()=>void][]=[
    ['New chat',()=>reset('arena')],['New Arena battle',()=>reset('arena')],
    ['Projects',()=>{setPage('projects');close()}],['Settings',()=>setDialog('settings')],['Account & plan',()=>setDialog('account')],
    ...(current?[['Export conversation',()=>setDialog('export')] as [string,()=>void]]:[])]
  const matches=(s:string)=>s.toLowerCase().includes(query.trim().toLowerCase())
  const complete=last?.author==='Synthesis'&&!running
  const rows=complete?openingComparison({status:'completed',finalAnswer:last?.text,messages:recent.filter(t=>t.round===1).map((t,i)=>({...t,speaker:i?'B':'A',modelName:t.author}))}):null
  if(!ready)return <div className="opening"><Mark/></div>
  return <div ref={area} className={'shell '+(sidebar?'mini ':'')+(panel?'with-panel':'')}>
    <aside>
      <div className="brand"><Mark small/>{!sidebar&&<b>Sangram <em>AI</em></b>}
        <button title="Toggle sidebar (Ctrl B)" aria-label="Toggle sidebar" onClick={()=>update({collapsed:!sidebar})}><PanelLeft/></button></div>
      <nav>
        <button title="New chat" disabled={running}  onClick={()=>reset('arena')}><SquarePen/><span>New chat</span><kbd>Ctrl N</kbd></button>
        <button title="Arena" disabled={running} className={page==='arena'?'active':''} onClick={()=>setPage('arena')}><Swords/><span>Arena</span><i/></button>
        <button title="Projects" disabled={running} className={page==='projects'?'active':''} onClick={()=>setPage('projects')}><FolderOpen/><span>Projects</span></button>
        <button title="Search" onClick={openPalette}><Search/><span>Search</span><kbd>Ctrl K</kbd></button>
      </nav>
      {!sidebar&&<div className="recent">
        <h4>Recent</h4>
        {history.length===0&&<p>Your conversations will appear here.</p>}
        {history.map(c=><button key={c.id} disabled={running} title={c.title} onClick={()=>load(c)} className={c.id===id?'selected':''}>
          {c.mode==='arena'?<Swords/>:<MessageSquare/>}<span>{c.title}</span></button>)}
      </div>}
      <div className="bottom">
        {!sidebar&&!pref.welcomed&&<button className="intro" onClick={()=>setDialog('welcome')}><Compass/> Getting started <ArrowUpRight/></button>}
        <button title="Settings" onClick={()=>setDialog('settings')}><Settings2/><span>Settings</span></button>
        <button title="Account and plan" onClick={()=>setDialog('account')}><div className="avatar"><UserRound/></div>
          <span><b>{account.email||'Sign in with Google'}</b><small>{account.email?'Free account':'Connect your account'}</small></span><ChevronRight/></button>
      </div>
      {!sidebar&&grip('left')}
    </aside>
    <main>
      <div className="top">
        <b>{page==='projects'?folder?.name||'Projects':current?.title||labels[page]}</b>
        <button className="quota" title="Account and free quota" onClick={()=>setDialog('account')}><ShieldCheck/>{signedIn?capLabel:'Free beta'}</button>
        <span className="connection"><i/>{!online?'Offline':signedIn?'Connected':'Signed out'}</span>
        <button title="Open commands" aria-label="Open commands" onClick={openPalette}><Command/></button>
        {page==='arena'&&current&&<button aria-label="Toggle comparison" title="Toggle comparison" aria-pressed={inspect} onClick={()=>setInspect(!inspect)}><PanelRight/></button>}
      </div>
      {page==='projects'?<Projects folder={folder} trail={trail} setTrail={setTrail} setFolder={setFolder} notify={notify} attach={attach}/>:
      <div className="body">
        <div className={current?'conversation':'home'}>
          {current?<>
            <header className="actions">
              <span>Arena · Groq Free</span>
              <button disabled={running} aria-label="Rename" title="Rename" onClick={()=>{setTitle(current.title);setDialog('rename')}}><Pencil/></button>
              <button disabled={running} title="Export" onClick={()=>setDialog('export')}><Download/> Export</button>
              <button disabled={running} title="Delete" aria-label="Delete" onClick={()=>setDialog('delete')}><Trash2/></button>
            </header>
            <div className="scroll" ref={transcript} onScroll={e=>{const el=e.currentTarget;scroll.current=el.scrollHeight-el.scrollTop-el.clientHeight<65}}>
              <div className="messages">
                {current.turns.map((t,i)=>{
                  const user=t.author==='You'
                  return <React.Fragment key={i}>
                    {t.round>0&&current.turns[i-1]?.round!==t.round&&<h4 className="round">{t.round<5?'0'+t.round+' / ':''}{stages[t.round-1]}</h4>}
                    <article className={user?'person':t.author==='System'?'failure':t.round===5?'final':'answer'}>
                      {!user&&<header><ModelIcon name={t.author}/><b>{t.author}</b>
                        {t.text&&<button title="Copy response" aria-label="Copy response" onClick={()=>api.copy(t.text).then(()=>notify('Copied')).catch(()=>notify(errorMessage))}><Copy/></button>}</header>}
                      <p>{t.text||'…'}</p>{t.files.map(name=><small key={name}><Paperclip/> {name}</small>)}
                    </article>
                  </React.Fragment>
                })}
                {!running&&question&&!complete&&last?.author!=='System'&&<button className="retry" onClick={()=>{setRunning(true);setPollKey(k=>k+1)}}><RefreshCw/> Check result</button>}
                {!running&&question&&<button className="retry" onClick={()=>{reset('arena');setDraft(question.text);if(question.files.length)notify('Reattach files to include them again.')}}><RefreshCw/> Use question again</button>}
              </div>
            </div></>:<div className="hero">
              <Mark/>
              <h1>What should we debate?</h1>
              <p>Two models. Four rounds. One synthesis.</p>
            </div>}
          <div className={'editorWrap '+(current?'compact':'')}>
            <div className="editor">
              <div className="picks">
                {selected.length===2&&selected.every(Boolean)?selected.map((m,i)=><React.Fragment key={i}>
                  {i===1&&<button className="swap" disabled={running} title="Swap models" aria-label="Swap models" onClick={()=>setPair([...pair].reverse())}><ArrowLeftRight/></button>}
                  <label><ModelIcon name={m!.name}/><select aria-label={'Model '+(i?'B':'A')} value={m!.id} disabled={running} onChange={e=>swap(i,e.target.value)}>
                    {models.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select><ChevronDown/></label>
                </React.Fragment>):<button onClick={catalog} disabled={catalogStatus==='loading'}><RefreshCw/>{catalogStatus==='loading'?'Checking free models…':'Free models unavailable · Retry'}</button>}
                <small title="Model A prepares the final recommendation">Groq Free</small>
              </div>
              <textarea ref={editor} aria-label="Prompt" rows={current?2:3} value={draft} maxLength={1000} placeholder={current?'Start a new debate…':'Ask a question or describe a decision…'}
                onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.ctrlKey&&e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();review()}}}/>
              {files.length>0&&<div className="tags">{files.map(f=><button key={f.name} title={'Remove '+f.name} onClick={()=>setFiles(prev=>prev.filter(item=>item!==f))}><FileText/>{f.name}<X/></button>)}</div>}
              {bytes>0&&<div className={'counter '+(bytes>1600?'over':'')}>{bytes>1600?'Shorten the question or remove a file. ':draft.trim().length<10?'Enter at least 10 characters. ':''}{bytes.toLocaleString()} / 1,600 bytes</div>}
              <footer>
                <button title="Attach a text file" disabled={running} aria-label="Attach a text file" onClick={choose}><Paperclip/><span>Attach</span></button>
                <button title="Browse project" aria-label="Browse project" disabled={running} onClick={()=>setPage('projects')}><FolderOpen/></button>
                <span/>
                {running?<button className="primary" disabled={stopping} onClick={stop}><Square/>{stopping?'Stopping…':'Stop'}</button>:
                  <button className="primary" disabled={waiting||starting||!online||(canStart&&!valid)} onClick={review}>
                    {waiting?'Connecting…':!signedIn?'Sign in with Google':canStart?'Start free battle':'Check availability'}<ArrowUp/></button>}
              </footer>
            </div>
            {!current&&<div className="examples">{examples.map((ex,i)=>{
              const Icon=symbol[i]
              return <button key={ex.title} onClick={()=>{setDraft(ex.question);editor.current?.focus()}}><Icon/><b>{ex.title}</b><span>{ex.label}</span><ArrowUpRight/></button>})}</div>}
            <div className="footnote"><LockKeyhole/> {signedIn?capLabel+' · Review before sending':'Free beta · Shared with your Sangram AI account'}</div>
          </div>
        </div>
        {panel&&<section className="inspector">
          {grip('right')}<header><h3>Battle overview</h3><button title="Close comparison" aria-label="Close comparison" onClick={()=>setInspect(false)}><X/></button></header>
          <p className="eyebrow" role="status">{running?'BATTLE IN PROGRESS':complete?'BATTLE COMPLETE':'BATTLE INCOMPLETE'}</p>
          <ol>{stages.map((s,i)=>{
            const done=complete||i<4&&recent.filter(t=>t.round===i+1).length===2
            return <li key={s} data-done={done} data-active={running&&i===Math.floor(recent.length/2)}>{done?<CheckCircle2/>:<Circle/>}{s}</li>
          })}</ol>
          {rows&&<section><h3>Response length</h3><p>Opening views and synthesis, in characters.</p>
            {rows.map(([label,text],i)=><div key={label} className={'measure tone'+i}>
              <div>{label}<b>{Array.from(text).length}</b></div><progress value={Array.from(text).length} max={Math.max(...rows.map(([,t])=>Array.from(t).length))}/>
            </div>)}
            <small>Length does not measure answer quality.</small>
          </section>}
          {complete&&<section><h3>Final recommendation</h3><p>{last?.text}</p></section>}
        </section>}
      </div>}
    </main>
    {dialog&&<Modal key={dialog} title={titles[dialog]} close={close}>
      {dialog==='settings'&&<Settings pref={pref} version={version} secure={secure} notify={notify} update={update} confirm={()=>setDialog('erase')}/>}
      {dialog==='account'&&<AccountPanel account={account} waiting={waiting||running} check={check} capacity={capacity}/>}
      {dialog==='welcome'&&<div className="settings"><h3>Not Side by Side. Head to Head.</h3>
        <p>Sign in with Google. Choose two free models above the question. Model A gives the final recommendation after four rounds. Each new question starts an independent debate.</p>
        <p>Projects stays read-only. You can review the exact text before it goes to Groq. Free slots are shared with the website. There is no paid fallback.</p>
        <button className="primary" onClick={()=>{update({welcomed:true});close()}}>Explore the Arena <ArrowRight/></button></div>}
      {dialog==='review'&&<div className="settings consent">
        <h3>{selected[0]?.name} vs {selected[1]?.name}</h3>
        <p>Four rounds. {selected[0]?.name} will synthesize the result. This uses one shared free battle, even if it fails or you stop it.</p>
        <h3>Question {files.length>0?'and attached text':''}</h3>
        <pre tabIndex={0}>{draft.trim()}{context?'\n\n'+context:''}</pre>
        <label><input type="checkbox" checked={consent} disabled={starting} onChange={e=>setConsent(e.target.checked)}/>I agree to send this question, attached text and debate replies to Groq and save them in my Sangram history. Groq may retain content for safety and reliability. Leave out private information.</label>
        <footer><button disabled={starting} onClick={close}>Back</button><button className="primary" disabled={!consent||!valid||!canStart||starting||waiting} onClick={submit}>{starting?'Starting…':'Confirm free battle'}<ArrowRight/></button></footer>
      </div>}
      {dialog==='preview'&&preview&&<Preview file={preview} attach={()=>attach(preview)}/>}
      {dialog==='palette'&&<div className="palette">
        <input autoFocus placeholder="Find a conversation or command…" aria-label="Search" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.parentElement?.querySelector<HTMLButtonElement>('button:enabled')?.click()}}/>
        {actions.filter(([name])=>matches(name)).map(([name,act])=><button disabled={running&&!['Settings','Account & plan'].includes(name)} key={name} onClick={act}><Command/>{name}</button>)}
        {history.filter(c=>matches(c.title)||c.turns.some(t=>matches(t.text))).map(c=><button key={c.id} disabled={running} onClick={()=>load(c)}><MessageSquare/>{c.title}</button>)}
        <p>No matching commands or conversations.</p>
      </div>}
      {dialog==='rename'&&<form onSubmit={e=>{e.preventDefault();if(title.trim()){setHistory(prev=>prev.map(c=>c.id===id?{...c,title:title.trim()}:c));close()}}}>
        <input autoFocus aria-label="Title" maxLength={100} value={title} onChange={e=>setTitle(e.target.value)}/><footer><button onClick={close} type="button">Cancel</button><button className="primary" disabled={!title.trim()}>Save</button></footer>
      </form>}
      {(dialog==='delete'||dialog==='erase')&&<><p>{dialog==='delete'?'This permanently removes “'+current?.title+'” from this PC. The online copy stays in your history.':'Remove this account’s local conversations. Online history will remain available.'} Export anything you need first.</p>
        <footer><button onClick={close}>Cancel</button><button className="danger" disabled={running} onClick={()=>{
          if(dialog==='erase'){setHistory([]);update({history:false})}else setHistory(prev=>prev.filter(c=>c.id!==id))
          reset(mode)
        }}>{dialog==='delete'?'Delete':'Clear and turn off'}</button></footer></>}
      {dialog==='export'&&<><p>Exports contain conversation text and attached file names. Choose a new file. Exports are not encrypted.</p>
        <footer><button className="soft" onClick={()=>save('txt')}>Plain text</button><button className="primary" onClick={()=>save('md')}>Markdown <Download/></button></footer></>}
      {notice&&<p role="status">{notice}</p>}
    </Modal>}
    {!dialog&&notice&&<div role="status" className="notice">{notice}</div>}
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
