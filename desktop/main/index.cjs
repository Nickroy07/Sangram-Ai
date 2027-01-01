'use strict'
const { app, BrowserWindow, protocol, session, ipcMain, clipboard, dialog, safeStorage, shell, Menu } = require('electron')
const path = require('node:path')
const fs = require('node:fs/promises')
const {vault,string} = require('./vault.cjs')
const {Projects,preview,local} = require('./projects.cjs')
const {account} = require('./account.cjs')
const {PIN} = require('./updates.cjs')
const home = 'sangram://app/'
const qa = process.argv.includes('--desktop-qa')
const smoke = qa && process.argv.includes('--qa-snapshots')
app.setName('Sangram AI')
if (qa) app.setPath('userData',path.join(app.getPath('appData'),'Sangram Desktop QA'))
if (smoke) app.setPath('userData',path.join(app.getPath('appData'),'Sangram Synthetic QA'))
app.setAppUserModelId('tech.sangramai.desktop')
app.enableSandbox()
protocol.registerSchemesAsPrivileged([{scheme:'sangram',privileges:{standard:true,secure:true,supportFetchAPI:true}}])
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self' data:; connect-src 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"
let win
function appearance(theme) {
  if (!['dark','light'].includes(theme)) throw Error('theme')
  if (process.platform==='win32') win.setTitleBarOverlay({color:theme==='light'?'#fafafd':'#121216',symbolColor:theme==='light'?'#252534':'#d4d3de',height:43})
}
function register(s) {
  const root=path.join(__dirname,'..','renderer-dist')
  s.protocol.handle('sangram',async req=>{
    const url = new URL(req.url)
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    if (req.method!=='GET' || url.host!=='app' || url.username || url.password || url.search ||
        !/^(index\.html|assets\/[A-Za-z0-9_.-]+\.(js|css|woff2|png|svg))$/.test(name)) return new Response(null,{status:403})
    const types={js:'text/javascript',css:'text/css',png:'image/png',html:'text/html',woff2:'font/woff2',svg:'image/svg+xml'}
    try {
      return new Response(await fs.readFile(path.join(root,name)),{headers:{
        'Content-Type':types[name.split('.').pop()],'Content-Security-Policy':csp,
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'
      }})
    } catch {return new Response(null,{status:404})}
  })
  s.setPermissionCheckHandler(()=>false)
  s.setPermissionRequestHandler((_w,_p,done)=>done(false))
  s.on('will-download',e=>e.preventDefault())
  const store=vault(app.getPath('userData'),safeStorage)
  const auth=account(store,url=>shell.openExternal(url))
  const project=new Projects()
  let readable=true
  const channel=(name,fn)=>ipcMain.handle('workspace:'+name,async(event,...args)=>{
    if(!win || event.sender!==win.webContents || !event.senderFrame || event.senderFrame!==event.sender.mainFrame ||
      event.senderFrame.url!==home) throw Error('Invalid origin')
    try {return await fn(...args)}
    catch {throw Error('Operation unavailable. Check access, file type and size.')}
  })
  channel('init',()=>{
    let state=null
    try {state=store.load()} catch {readable=false}
    return {state,secure:readable && store.secure(),version:app.getVersion(),updates:!!PIN,smoke}
  })
  if(smoke) {
    const sequence=['home','arena','light','done']
    const captures={}
    const restoredExample=!!store.load()?.chats.some(c=>c.turns.at(-1)?.author==='Synthesis')
    channel('snapshot',async (stage,sandbox,isolation)=>{
      if(sequence.shift()!==stage)throw Error('Unexpected check')
      const dir=app.getPath('userData')
      if(stage==='done'){
        const sample=store.load()?.chats.find(chat=>chat.title.startsWith('Should we launch a small beta'))
        const summary={app:app.getVersion(),packaged:app.isPackaged,encrypted:store.secure(),
          actualAnswers:sample?.turns.filter(t=>t.round>=1&&t.round<=4).length,
          synthesis:sample?.turns.at(-1)?.author==='Synthesis',
          sandbox:sandbox===true,isolation:isolation===true,restored:restoredExample,captures,
          processes:app.getAppMetrics().map(m=>({type:m.type,workingSetKiB:m.memory.workingSetSize}))}
        await fs.writeFile(path.join(dir,'check.json'),JSON.stringify(summary))
        setImmediate(()=>app.quit())
        return
      }
      const image=await win.webContents.capturePage()
      if(image.isEmpty()) throw Error('No image')
      captures[stage]={content:win.getContentSize(),scales:image.getScaleFactors(),image:image.getSize()}
      await fs.writeFile(path.join(dir,stage+'.png'),image.toPNG())
    })
  }
  channel('persist',data=>{
    if(!readable) throw Error('locked')
    store.save(data)
    return true
  })
  channel('account',action=>{
    if (!['status','pair','exchange','logout'].includes(action)) throw Error('action')
    return auth(action)
  })
  channel('choose',async()=>{
    const picker=await dialog.showOpenDialog(win,{properties:['openDirectory'],title:'Open a read-only project'})
    if(!picker.canceled) return project.open(picker.filePaths[0])
    return null
  })
  channel('folder',id=>project.list(id===null?null:string(id,36)))
  channel('preview',id=>project.read(string(id,36)))
  channel('detach',()=>project.clear())
  channel('attachment',async()=>{
    const picker=await dialog.showOpenDialog(win,{properties:['openFile'],title:'Preview a text attachment',
      filters:[{name:'Text and source files',extensions:['txt','md','json','csv','py','js','ts','jsx','tsx','html','css','diff','patch','rs','go','java','yaml','yml']}]})
    if(picker.canceled) return null
    const p=picker.filePaths[0]
    if(!local(p)) throw Error('path')
    return preview(await fs.realpath(path.dirname(p)),p)
  })
  channel('export',async(text,ext)=>{
    if(!['md','txt'].includes(ext)) throw Error('format')
    string(text,700000)
    const picked=await dialog.showSaveDialog(win,{defaultPath:'Sangram-conversation.'+ext,
      title:'Export a new file',filters:[{name:ext==='md'?'Markdown':'Plain text',extensions:[ext]}]})
    if(picked.canceled) return false
    if(!local(picked.filePath) || path.extname(picked.filePath).toLowerCase()!=='.'+ext ||
      path.basename(picked.filePath).includes(':')) throw Error('path')
    await fs.writeFile(picked.filePath,text,{flag:'wx',mode:0o600})
    return true
  })
  channel('copy',text=>clipboard.writeText(string(text,700000)))
  channel('appearance',appearance)
}
function create() {
  win=new BrowserWindow({width:1320,height:860,minWidth:860,minHeight:610,backgroundColor:'#121216',
    title:'Sangram AI',titleBarStyle:'hidden',titleBarOverlay:{color:'#121216',symbolColor:'#d4d3de',height:43},
    show:false,webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,
      nodeIntegration:false,nodeIntegrationInWorker:false,webviewTag:false,webSecurity:true,
      allowRunningInsecureContent:false,devTools:false,spellcheck:false,webSQL:false}})
  const wc=win.webContents
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  for(const ev of ['will-navigate','will-frame-navigate','will-redirect','will-attach-webview']) wc.on(ev,e=>e.preventDefault())
  wc.on('render-process-gone',async()=>{
    const r=await dialog.showMessageBox(win,{type:'error',buttons:['Reopen workspace','Close'],message:'The workspace stopped. Unsaved drafts may be lost.'})
    if(r.response===0) await win.loadURL(home)
    else win.close()
  })
  if(smoke)setTimeout(()=>app.exit(2),60000).unref()
  win.once('ready-to-show',()=>win.show())
  win.on('closed',()=>{win=null})
  win.loadURL(home)
}
if(!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance',()=>{ if(win){ if(win.isMinimized()) win.restore();win.focus() } })
  app.whenReady().then(()=>{Menu.setApplicationMenu(null);register(session.defaultSession);create()})
  app.on('window-all-closed',()=>app.quit())
}
