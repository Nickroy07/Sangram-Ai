import React, {useEffect,useRef,useState} from 'react'
import {ArrowUpRight, Check, ChevronRight, FileText, Folder, FolderOpen, LogOut, Moon, Sun, X, ShieldCheck, Laptop, Paperclip, CircleHelp, ArrowLeft, LockKeyhole} from 'lucide-react'
const api=window.sangram
export function Modal({title,close,children}:{title:string,close:()=>void,children:React.ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{const d=ref.current!;d.showModal();return ()=>d.close()},[])
  return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close()}}>
    <header><h2>{title}</h2><button aria-label="Close" onClick={close}><X/></button></header>{children}
  </dialog>
}
export function Preview({file,attach}:{file:Attachment,attach:()=>void}){
  const diff=/\.(diff|patch)$/i.test(file.name)
  return <section className="preview">
    <header><b>{file.name}</b><span>{diff?'Diff · Read only':'Read only'}</span></header>
    <pre tabIndex={0}>{diff?file.text.split('\n').map((line,i)=>
      <span key={i} className={line.startsWith('+')?'added':line.startsWith('-')?'removed':line.startsWith('@@')?'hunk':''}>{line}{'\n'}</span>):file.text}</pre>
    <footer><span>Review before sending</span><button className="primary" disabled={!file.text.trim()} onClick={attach}><Paperclip/> Attach as context</button></footer>
  </section>
}
type Trail={id:string|null,name:string}[]
export function Projects({folder,setFolder,trail,setTrail,attach,notify}:{
  folder:Folder|null,setFolder:(f:Folder|null)=>void,trail:Trail,setTrail:(t:Trail)=>void,attach:(f:Attachment)=>void,notify:(s:string)=>void}){
  const [file,setFile]=useState<Attachment|null>(null)
  const [busy,setBusy]=useState(false)
  async function open(next?:Trail){
    setBusy(true)
    try{
      const f=next?await api.folder(next.at(-1)!.id):await api.choose()
      if(f){setFile(null);setFolder(f);setTrail(next || [{id:null,name:f.name}])}
    }catch{notify('Could not open this folder. Choose a local project folder.')}
    finally{setBusy(false)}
  }
  async function read(id:string){
    setBusy(true)
    try{setFile(await api.preview(id))}catch{setFile(null);notify('File blocked. Use non-sensitive UTF-8 text up to 192 KB.')}
    finally{setBusy(false)}
  }
  return <div className="project">
    <header><div><div className="eyebrow">LOCAL WORKSPACE</div><h1>Projects</h1></div>
      {folder&&<button onClick={()=>{api.detach();setFile(null);setTrail([]);setFolder(null)}} disabled={busy}>Close folder</button>}
      <button className="soft" onClick={()=>open()} disabled={busy}><FolderOpen/> Open folder</button>
    </header>
    {!folder?<div className="empty"><FolderOpen/><h2>Bring your own context</h2>
      <p>Choose a local folder to browse text, code and diffs. Only folders you open are listed. Hidden files and common secret names are excluded.</p>
      <p>Read only. Selected text is shared only after you confirm a battle.</p></div>:
      <div className="explorer">
        <section className="files"><header>{trail.length>1&&<button aria-label="Parent folder" disabled={busy} onClick={()=>open(trail.slice(0,-1))}><ArrowLeft/></button>}
          <strong title={trail.map(t=>t.name).join(' / ')}>{folder.name}</strong></header>
          {folder.entries.map(e=><button key={e.id} disabled={busy} className={!e.directory&&file?.name===e.name?'selected':''}
            onClick={()=>e.directory?open([...trail,e]):read(e.id)} title={e.name}>
            {e.directory?<Folder/>:<FileText/>}<span>{e.name}</span>{e.directory&&<ChevronRight/>}</button>)}
          {!folder.entries.length&&<p>No supported files.</p>}{folder.truncated&&<p>Showing the first 200 items.</p>}
        </section>
        {file?<Preview file={file} attach={()=>attach(file)}/>:<div className="empty"><FileText/><p>Select a file to preview it. Use Attach as context to include it in your draft.</p></div>}
      </div>}
  </div>
}

const messages:Record<string,string>={
  guest:'Sign in with Google in your browser. Enter the code shown here to connect this PC for 30 minutes.',
  held:'Desktop sign-in has not been enabled on this server. Your web account is unchanged.',
  offline:'Account service unavailable. Check the connection and try again.',
  expired:'This sign-in expired. Start a new pairing in your browser.',
  limited:'Too many requests. Wait a minute before trying again.',
  localLogout:'Local credentials removed. Remote sign-out could not be confirmed.',
  locked:'Windows secure storage is unavailable. Sign-in is paused.',
  pending:'Type this code on sangramai.tech in the browser. Confirm your Google account and approve this PC within three minutes.'
}
export function AccountPanel({account,check,waiting,capacity}:{account:Account,check:(a:'pair'|'exchange'|'logout'|'status')=>void,waiting:boolean,capacity:Capacity|null}){
  return <div className="account">
    <div className="row"><div className="avatar"><Laptop/></div><div><b>{account.email||'Connect this PC'}</b><p>{account.email?'Signed in with Google':'Sangram AI · Windows beta'}</p></div></div>
    {messages[account.state]&&<p role="status">{messages[account.state]}</p>}
    {account.state==='pending'&&<code className="code">{account.code}</code>}
    <div className="row">
      {account.email?<><button className="soft" disabled={waiting} onClick={()=>check('logout')}><LogOut/> Sign out</button>
        <button disabled={waiting} onClick={()=>check('status')}>Refresh account</button></>:
        <><button className="primary" disabled={waiting} onClick={()=>check(account.state==='pending'?'exchange':'pair')}>
          {waiting?'Connecting…':account.state==='pending'?'Check approval':'Continue with Google'} <ArrowUpRight/></button>
          {account.state==='pending'&&<button onClick={()=>check('pair')} disabled={waiting}>New code</button>}
          {['offline','limited','held'].includes(account.state)&&<button disabled={waiting} onClick={()=>check('logout')}>Forget session</button>}</>}
    </div>
    <section className="plan">
      <div className="eyebrow">SANGRAM AI · FREE BETA</div><h2>Cloud battles</h2>
      <div className="feature"><Check/> Website and desktop <span>Shared quota</span></div>
      <div className="feature"><LockKeyhole/> Paid fallback <span>Off</span></div>
      {capacity?<><p>{capacity.accountRemaining} of {capacity.accountLimit} battles left in the rolling 24-hour window.</p>
        <meter aria-label="Battles remaining" min={0} max={capacity.accountLimit} value={capacity.accountRemaining}/>
        <p>{capacity.siteRemaining} of {capacity.siteLimit} shared slots remaining.</p></>:<p>{account.email?'Free capacity is unavailable. Refresh your account to check again.':'Sign in to check remaining battles.'}</p>}
      <p>Starting a battle uses one free slot, even if it fails or you stop it. No subscription or card is required.</p>
    </section>
  </div>
}
export function Settings({pref,update,confirm,version,secure,notify}:{pref:Preferences,update:(p:Partial<Preferences>)=>void,confirm:()=>void,version:string,secure:boolean,notify:(s:string)=>void}){
  return <div className="settings">
    <h3>Appearance</h3>
    <div className="row">{(['dark','light'] as const).map(t=><button key={t} className="soft" aria-pressed={pref.theme===t} onClick={()=>update({theme:t})}>
      {t==='dark'?<Moon/>:<Sun/>}{t==='dark'?'Dark':'Light'}</button>)}</div>
    <h3><ShieldCheck/> Privacy</h3>
    <label><input type="checkbox" disabled={!secure} checked={secure&&pref.history} onChange={e=>e.target.checked?update({history:true}):confirm()}/> Save encrypted history on this PC</label>
    <p>{secure?'Windows protects local history for this account.':'Secure storage unavailable. Only this session is available.'} Local history includes file names. Sending shares the selected text with Groq and saves the debate in your online history. Turning local history off does not remove the online copy.</p>
    <h3>Version & updates</h3><p>Sangram AI Desktop {version} · Windows x64<br/>Unsigned Windows beta. Automatic updates are off until a trusted signing key and release are available.</p>
    <h3><CircleHelp/> Help</h3>
    <p>Ctrl K opens commands. Ctrl N opens a new Arena. Ctrl Enter reviews a battle. Escape requests cancellation. Open a .diff or .patch file in Projects to review changes without applying them.</p>
    <p>For feedback, email nikhil@sangramai.tech. Leave out private files and credentials.</p>
    <button className="soft" onClick={()=>api.copy('nikhil@sangramai.tech').then(()=>notify('Feedback address copied')).catch(()=>notify('Clipboard unavailable.'))}>Copy feedback address</button>
  </div>
}
