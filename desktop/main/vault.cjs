'use strict'
const fs = require('node:fs')
const path = require('node:path')
const themes = ['dark','light']
const models = Object.values(require('./arena.cjs').pins).map(([,name])=>name)
function string(value,max) {
  if (typeof value !== 'string' || value.length > max) throw Error('input')
  return value
}
function clean(data) {
  if (!Array.isArray(data.chats) || data.chats.length > 100 || !themes.includes(data.theme)) throw Error('state')
  const chats = data.chats.map(chat => {
    if (!/^[a-f0-9-]{36}$/.test(chat.id) || chat.mode!=='arena' ||
        !Number.isSafeInteger(chat.updated) || !Array.isArray(chat.turns) || chat.turns.length>80) throw Error('state')
    return { id:chat.id,title:string(chat.title,100),mode:chat.mode,updated:chat.updated,turns:chat.turns.map(t=>{
      if (!['You','Synthesis','System',...models].includes(t.author) || !Number.isInteger(t.round) || t.round < 0 || t.round>5 ||
        !Array.isArray(t.files) || t.files.length>6) throw Error('turn')
      return {author:t.author,text:string(t.text,8000),round:t.round, files:t.files.map(x=>string(x,255))}
    })}
  })
  return {theme:data.theme,history:!!data.history,collapsed:!!data.collapsed,welcomed:!!data.welcomed,chats:data.history ? chats:[]}
}
function vault(dir,security) {
  const file = (key,ext='bin') => path.join(dir,key+'.'+ext)
  const secure = () => security.isEncryptionAvailable() && (!security.getSelectedStorageBackend || process.platform!=='linux' || security.getSelectedStorageBackend()!=='basic_text')
  function read(key) {
    if (!fs.existsSync(file(key))) return null
    if (!secure() || fs.statSync(file(key)).size > 12*1024*1024) throw Error('vault')
    return JSON.parse(security.decryptString(fs.readFileSync(file(key))))
  }
  function write(key,data) {
    if (!secure()) throw Error('vault')
    const bytes = security.encryptString(JSON.stringify(data))
    if (bytes.length > 12*1024*1024) throw Error('full')
    fs.writeFileSync(file(key,'tmp'),bytes,{flag:'w',mode:0o600})
    fs.renameSync(file(key,'tmp'),file(key))
  }
  function namespace(profile){
    if(!profile)return 'arena-guest'
    if(!/^[a-f0-9]{64}$/.test(profile))throw Error('profile')
    return 'arena-'+profile
  }
  return {secure,load:profile=>{ const value=read(namespace(profile)); return value && clean(value) },
    save:(value,profile)=>write(namespace(profile),clean(value)),token:()=>read('account'),
    remember:token=>write('account',string(token,4400)),
    forget:()=>{ for (const ext of ['bin','tmp']) fs.rmSync(file('account',ext),{force:true}) }}
}
module.exports = { vault,clean,string }
