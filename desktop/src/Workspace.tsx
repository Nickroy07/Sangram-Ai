import React,{useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Swords,SquarePen,FolderOpen,PanelLeft,Search,Settings2,Command,MessageSquare,ArrowUp,
  Paperclip,ArrowLeftRight,ChevronDown,ArrowUpRight,Copy,Download,FileText,PanelRight,
  Pencil,Trash2,RefreshCw,Square,FlaskConical,ArrowRight,Scale,CodeXml,ChartNoAxesCombined,UserRound,
  Circle,ChevronRight,ShieldCheck,CheckCircle2,LockKeyhole,X,Orbit,Compass,Layers3} from 'lucide-react'
import {openingComparison} from '../../frontend/src/components/comparisonData.js'
import {examples,stages,models,run,exportChat} from './demo.cjs'
import {Mark} from './Brand'
import {AccountPanel,Projects,Settings,Modal,Preview} from './Panels'
import './workspace.css'

const api=window.sangram
type Page = Mode|'projects'
type Dialog = 'palette'|'settings'|'account'|'rename'|'delete'|'erase'|'export'|'preview'|'welcome'|null
const defaults:Preferences={theme:'dark',history:true,collapsed:false,chats:[],welcomed:false}
const symbol=[Scale,ChartNoAxesCombined,CodeXml]
const persona=[Orbit,Compass,Layers3]
const unique=()=>crypto.randomUUID()
const titles={palette:'Quick commands',account:'Account & plan',settings:'Settings',rename:'Rename conversation',delete:'Delete conversation?',erase:'Turn off history?',export:'Export conversation',preview:'Review attachment',welcome:'Welcome to Sangram AI'}
const labels={chat:'New chat',arena:'Arena',projects:'Projects'}
const errorMessage='This action could not be completed. Try again or check your permissions.'
function ModelIcon({name}:{name:string}) {
  const n=models.indexOf(name)
  const Icon=persona[n]||ShieldCheck
  return <span className={'portrait tone'+n}><Icon/></span>
}
function App(){
  const [ready,setReady]=useState(false)
  const [capture,setCapture]=useState<'home'|'arena'|'light'|null>(null)
  const [secure,setSecure]=useState(false)
  const [version,setVersion]=useState('')
  const [pref,setPref]=useState(defaults)
  const [page,setPage]=useState<Page>('arena')
  const [mode,setMode]=useState<Mode>('arena')
  const [draft,setDraft]=useState('')
  const [files,setFiles]=useState<Attachment[]>([])
  const [history,setHistory]=useState<Chat[]>([])
  const [id,setId]=useState('')
  const [pair,setPair]=useState(models.slice(0,2))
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
  const control=useRef<AbortController|null>(null)
  const editor=useRef<HTMLTextAreaElement>(null)
  const transcript=useRef<HTMLDivElement>(null)
  const scroll=useRef(true)
  const area=useRef<HTMLDivElement>(null)
  const counter=useRef<number>()
  const current=history.find(c=>c.id===id)
  const last=current?.turns.at(-1)
  const round=last?.round||0
  const question=current?.turns.findLast(t=>t.author==='You')
  const turnStart=question?current!.turns.lastIndexOf(question):0
  const recent=current?.turns.slice(turnStart+1)||[]
  const sidebar=pref.collapsed
  const panel=page==='arena'&&current&&inspect
  const notify=(s:string)=>{setNotice(s);window.clearTimeout(counter.current);counter.current=window.setTimeout(()=>setNotice(''),4100)}
  const update=(p:Partial<Preferences>)=>setPref(prev=>({...prev,...p}))
  async function check(action:'status'|'pair'|'logout'|'exchange'){
    setWaiting(true)
    try{setAccount(await api.account(action))}catch{setAccount({state:'offline'})}finally{setWaiting(false)}
  }
  useEffect(()=>{
    api.init().then(info=>{
      setSecure(info.secure)
      if(info.smoke)setCapture('home')
      setVersion(info.version)
      if(info.state){
        setPref(info.smoke?defaults:{...info.state,chats:[]})
        setHistory(info.smoke?info.state.chats.slice(0,1):info.state.chats)
      }
      setReady(true)
      if(!info.secure)notify('Secure storage is locked. History will stay in this session.')
    }).catch(()=>{setReady(true);notify('Storage unavailable. Using a temporary session.')})
    check('status')
    const sync=()=>{setOnline(navigator.onLine);if(navigator.onLine)check('status')}
    window.addEventListener('offline',sync);window.addEventListener('online',sync)
    return ()=>{window.removeEventListener('offline',sync);window.removeEventListener('online',sync)}
  },[])
  useEffect(()=>{
    document.documentElement.dataset.theme=pref.theme
    api.appearance(pref.theme).catch(()=>{})
  },[pref.theme])
  useEffect(()=>{
    if(!ready || !secure)return
    // Never serialize large file bodies or store draft text. Commit between turns.
    if(running)return
    api.persist({...pref,chats:pref.history?history:[]}).catch(()=>notify('Could not save history. Export important work before closing.'))
  },[pref,history,ready,secure,running])
  useEffect(()=>{
    if(transcript.current&&scroll.current)transcript.current.scrollTop=transcript.current.scrollHeight
  },[history,id,page])
  function close(){setDialog(null);setPreview(null);setQuery('')}
  function reset(p:Mode) {
    if(running)return
    setId('');setDraft('');setFiles([]);setMode(p);setPage(p);setInspect(false);close()
    requestAnimationFrame(()=>editor.current?.focus())
  }
  function load(c:Chat) {
    if(running)return
    setPage(c.mode);setMode(c.mode);setId(c.id);setFiles([]);setDraft('');setInspect(c.mode==='arena');close()
    const tail=c.turns.slice(c.turns.map(t=>t.author).lastIndexOf('You')+1)
    const seen=[...new Set(tail.filter(t=>models.includes(t.author)).map(t=>t.author))]
    if(seen.length)setPair([seen[0],seen[1]||models.find(m=>m!==seen[0])!])
    scroll.current=true
  }
  function openPalette(){setQuery('');setDialog('palette')}
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!dialog&&running)control.current?.abort()
      if(!e.ctrlKey || dialog)return
      switch(e.key.toLowerCase()){
        case 'k':e.preventDefault();openPalette();break
        case 'n':e.preventDefault();reset('chat');break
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
  async function submit(retry=false,example?:string) {
    const prompt=retry?question?.text:example||draft.trim()
    if(!prompt||running||control.current||page==='projects'||prompt.length>6000)return
    const selected=retry?[]:files
    if(retry&&question?.files.length)return notify('Reattach the original files in a new turn.')
    if(!current&&history.length>=100)return notify('History is full. Export and remove an older conversation first.')
    const previous=current?(retry?current.turns.slice(0,turnStart):current.turns):[]
    if(previous.length>68)return notify('This conversation is full. Start a new one to continue.')
    const signal=new AbortController()
    control.current=signal
    setRunning(true);scroll.current=true
    const entry:Chat={id:current?.id||unique(),title:current?.title||prompt.slice(0,68),mode,updated:Date.now(),
      turns:[...previous,{author:'You',text:prompt,round:0,files:selected.map(f=>f.name)}]}
    const change=()=>setHistory(prev=>[{...entry,turns:[...entry.turns]},...prev.filter(c=>c.id!==entry.id)])
    const system=(text:string)=>{entry.turns.push({author:'System',text,files:[],round:0});change()}
    change();setId(entry.id);setInspect(mode==='arena')
    if(!retry){setFiles([]);setDraft('')}
    try{
      for await(const step of run({mode,pair,question:prompt,files:selected},signal.signal)){
        if(step.kind==='start')entry.turns.push({author:step.author,round:step.round,text:'',files:[]})
        if(step.kind==='delta'){
          const i=entry.turns.length-1
          entry.turns[i]={...entry.turns[i],text:entry.turns[i].text+step.chunk}
        }
        change()
      }
      if(signal.signal.aborted)system('Stopped. Any partial response is incomplete.')
    }catch{system('Demo failed. No cloud request was made. You can retry.')}
    finally{control.current=null;setRunning(false)}
  }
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
    ['New chat',()=>reset('chat')],['New Arena battle',()=>reset('arena')],
    ['Projects',()=>{setPage('projects');close()}],['Settings',()=>setDialog('settings')],['Account & plan',()=>setDialog('account')],
    ...(current?[['Export conversation',()=>setDialog('export')] as [string,()=>void]]:[])]
  const matches=(s:string)=>s.toLowerCase().includes(query.trim().toLowerCase())
  const complete=last?.author==='Synthesis'&&!running
  // Opt-in release checks use a separate synthetic profile. Capture only this
  // packaged renderer, never the desktop, account pages or external files.
  useEffect(()=>{
    if(!capture||!ready||running||dialog||files.length||folder||account.email)return
    if(capture==='arena'&&!complete)return
    let active=true
    async function record(){
      await document.fonts.ready
      await Promise.all(Array.from(document.images,img=>img.decode().catch(()=>{})))
      await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))
      if(!active || !capture)return
      await api.snapshot(capture)
      if(capture==='home'){
        setCapture('arena')
        await submit(false,examples[0].question)
      }else if(capture==='arena'){
        setCapture('light')
        reset('chat')
        update({theme:'light'})
      }else{
        setCapture(null)
        await api.snapshot('done')
      }
    }
    record().catch(()=>notify('Packaged QA capture failed.'))
    return ()=>{active=false}
  },[capture,ready,running,complete,dialog,files.length,folder,account.email])
  const rows=complete?openingComparison({status:'completed',finalAnswer:last?.text,messages:recent.filter(t=>t.round===1).map((t,i)=>({...t,speaker:i?'B':'A',modelName:t.author}))}):null
  if(!ready)return <div className="opening"><Mark/></div>
  return <div ref={area} className={'shell '+(sidebar?'mini ':'')+(panel?'with-panel':'')}>
    <aside>
      <div className="brand"><Mark small/>{!sidebar&&<b>Sangram <em>AI</em></b>}
        <button title="Toggle sidebar (Ctrl B)" aria-label="Toggle sidebar" onClick={()=>update({collapsed:!sidebar})}><PanelLeft/></button></div>
      <nav>
        <button title="New chat" disabled={running} className={page==='chat'?'active':''} onClick={()=>reset('chat')}><SquarePen/><span>New chat</span><kbd>Ctrl N</kbd></button>
        <button title="Arena" disabled={running} className={page==='arena'?'active':''} onClick={()=>reset('arena')}><Swords/><span>Arena</span><i/></button>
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
          <span><b>{account.email||'Local workspace'}</b><small>{account.email?'Account & plan':'Sign in to connect'}</small></span><ChevronRight/></button>
      </div>
      {!sidebar&&grip('left')}
    </aside>
    <main>
      <div className="top">
        <b>{page==='projects'?folder?.name||'Projects':current?.title||labels[page]}</b>
        <button className="demo" onClick={()=>setDialog('welcome')}><FlaskConical/> Scripted demo</button>
        <span className="connection" title="Local workspace · No cloud inference"><i/>{!online?'Offline':account.email?'Connected':'Local only'}</span>
        <button title="Open commands" aria-label="Open commands" onClick={openPalette}><Command/></button>
        {page==='arena'&&current&&<button aria-label="Toggle comparison" title="Toggle comparison" aria-pressed={inspect} onClick={()=>setInspect(!inspect)}><PanelRight/></button>}
      </div>
      {page==='projects'?<Projects folder={folder} trail={trail} setTrail={setTrail} setFolder={setFolder} notify={notify} attach={attach}/>:
      <div className="body">
        <div className={current?'conversation':'home'}>
          {current?<>
            <header className="actions">
              <span>{mode==='arena'?'Arena':'Chat'} · Local demo</span>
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
                      {!user&&<header><ModelIcon name={t.author}/><b>{t.author}</b>{t.author!=='System'&&<small>Demo</small>}
                        {t.text&&<button title="Copy response" aria-label="Copy response" onClick={()=>api.copy(t.text).then(()=>notify('Copied')).catch(()=>notify(errorMessage))}><Copy/></button>}</header>}
                      <p>{t.text||'…'}</p>{t.files.map(name=><small key={name}><Paperclip/> {name}</small>)}
                    </article>
                  </React.Fragment>
                })}
                {!running&&question&&!question.files.length&&<button className="retry" onClick={()=>submit(true)}><RefreshCw/> Regenerate demo</button>}
              </div>
            </div></>:<div className="hero">
              <Mark/>
              <h1>{mode==='arena'?'What should we debate?':'What’s on your mind?'}</h1>
              <p>{mode==='arena'?'Two perspectives. Four rounds. One synthesis.':'Explore a question in a private, local demo.'}</p>
            </div>}
          <div className={'editorWrap '+(current?'compact':'')}>
            <div className="editor">
              <div className="picks">
                {pair.slice(0,mode==='arena'?2:1).map((m,i)=><React.Fragment key={i}>
                  {i===1&&<button className="swap" disabled={running} title="Swap speakers" aria-label="Swap speakers" onClick={()=>swap(0,m)}><ArrowLeftRight/></button>}
                  <label><ModelIcon name={m}/><select aria-label={'Demo role '+(i?'B':'A')} value={m} disabled={running} onChange={e=>swap(i,e.target.value)}>
                    {models.map(n=><option key={n}>{n}</option>)}</select><ChevronDown/></label>
                </React.Fragment>)}
                <small>Demo roles</small>
              </div>
              <textarea ref={editor} aria-label="Prompt" rows={current?2:3} value={draft} maxLength={6000} placeholder={mode==='arena'?'Ask a question or describe a decision…':'Type a message…'}
                onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.ctrlKey&&e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();submit()}}}/>
              {files.length>0&&<div className="tags">{files.map(f=><button key={f.name} title={'Remove '+f.name} onClick={()=>setFiles(prev=>prev.filter(item=>item!==f))}><FileText/>{f.name}<X/></button>)}</div>}
              <footer>
                <button title="Attach a text file" aria-label="Attach a text file" onClick={choose}><Paperclip/><span>Attach</span></button>
                <button title="Browse project" aria-label="Browse project" disabled={running} onClick={()=>setPage('projects')}><FolderOpen/></button>
                <span/>
                {running?<button className="primary" onClick={()=>control.current?.abort()}><Square/> Stop</button>:
                  <button className="primary" disabled={!draft.trim()} onClick={()=>submit()}>{mode==='arena'?'Start demo battle':'Send demo'}<ArrowUp/></button>}
              </footer>
            </div>
            {!current&&<div className="examples">{examples.map((ex,i)=>{
              const Icon=symbol[i]
              return <button key={ex.title} onClick={()=>{setDraft(ex.question);editor.current?.focus()}}><Icon/><b>{ex.title}</b><span>{ex.label}</span><ArrowUpRight/></button>})}</div>}
            <div className="footnote"><LockKeyhole/> {secure?'Scripted responses · Nothing sent to AI providers':'Temporary session · History unavailable'}</div>
          </div>
        </div>
        {panel&&<section className="inspector">
          {grip('right')}<header><h3>Battle overview</h3><button title="Close comparison" aria-label="Close comparison" onClick={()=>setInspect(false)}><X/></button></header>
          <p className="eyebrow" role="status">{running?'DEMO IN PROGRESS':complete?'DEMO COMPLETE':'INCOMPLETE DEMO'}</p>
          <ol>{stages.map((s,i)=>{
            const done=complete||round>i+1||!running&&recent.filter(t=>t.round===i+1).length===2&&i<3&&last?.author!=='System'
            return <li key={s} data-done={done} data-active={running&&round===i+1}>{done?<CheckCircle2/>:<Circle/>}{s}</li>
          })}</ol>
          {rows&&<section><h3>Response length</h3><p>Opening views and synthesis, in characters.</p>
            {rows.map(([label,text],i)=><div key={label} className={'measure tone'+i}>
              <div>{label}<b>{Array.from(text).length}</b></div><progress value={Array.from(text).length} max={Math.max(...rows.map(([,t])=>Array.from(t).length))}/>
            </div>)}
            <small>Length does not measure answer quality.</small>
          </section>}
          {complete&&<section><h3>Trade-off & next step</h3><p>{last?.text}</p></section>}
        </section>}
      </div>}
    </main>
    {dialog&&<Modal key={dialog} title={titles[dialog]} close={close}>
      {dialog==='settings'&&<Settings pref={pref} version={version} secure={secure} notify={notify} update={update} confirm={()=>setDialog('erase')}/>}
      {dialog==='account'&&<AccountPanel account={account} waiting={waiting} check={check}/>}
      {dialog==='welcome'&&<div className="settings"><h3>Not Side by Side. Head to Head.</h3>
        <p>Pick a sample task or type a prompt. This test build plays scripted examples with three selectable roles. Custom prompts use a general example. No AI model runs locally or in the cloud.</p>
        <p>Use Projects to inspect files and attach context. No attached content is sent. The account page shows sign-in and plan availability.</p>
        <button className="primary" onClick={()=>{update({welcomed:true});close()}}>Explore the workspace <ArrowRight/></button></div>}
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
      {(dialog==='delete'||dialog==='erase')&&<><p>{dialog==='delete'?'This permanently removes “'+current?.title+'” from this PC.':'Clear all saved conversations on this PC and keep future conversations in memory only.'} Export anything you need first.</p>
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
