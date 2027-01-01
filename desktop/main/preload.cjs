'use strict'
const {contextBridge,ipcRenderer} = require('electron')
// No direct IPC, event callbacks, filesystem handles or arbitrary URL APIs.
const invoke = (name,...args) => ipcRenderer.invoke('workspace:'+name,...args)
contextBridge.exposeInMainWorld('sangram',Object.freeze({
  init:()=>invoke('init'), persist:(data,profile)=>invoke('persist',data,profile),
  arena:(action,value)=>invoke('arena',action,value),
  snapshot:stage=>invoke('snapshot',stage,process.sandboxed,process.contextIsolated),
  choose:()=>invoke('choose'), folder:id=>invoke('folder',id), preview:id=>invoke('preview',id),
  detach:()=>invoke('detach'), attachment:()=>invoke('attachment'),
  export:(text,format)=>invoke('export',text,format),
  copy:text=>invoke('copy',text), account:action=>invoke('account',action),
  appearance:theme=>invoke('appearance',theme)
}))
