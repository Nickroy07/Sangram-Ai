const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const {Projects,allowed,preview}=require('../main/projects.cjs')
const {vault,clean}=require('../main/vault.cjs')
const {run,models,examples,exportChat}=require('../src/demo.cjs')
const {account}=require('../main/account.cjs')
const {verifyRelease,verifyArtifact}=require('../main/updates.cjs')
const sample={mode:'arena',pair:models.slice(0,2),question:examples[0].question,files:[]}
const temp=t=>{
  const root=fs.mkdtempSync(path.join(__dirname,'../qa-fixture-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  return root
}

test('four rounds produce exactly two answers each and a synthesis, with deterministic streaming',async()=>{
  for(const mode of ['chat','arena']){
    async function collect(){
      const result=[]
      for await(const step of run({...sample,mode},new AbortController().signal,async()=>{})){
        if(step.kind==='start')result.push({...step,text:''})
        if(step.kind==='delta')result.at(-1).text+=step.chunk
      }
      return result
    }
    const list=await collect()
    assert.deepEqual(list,await collect())
    assert.deepEqual(list.map(t=>t.round),mode==='arena'?[1,1,2,2,3,3,4,4,5]:[0])
    assert.ok(list.every(t=>t.text.length>20))
    if(mode==='arena')assert.match(list.at(-1).text,/private beta/)
  }
})

test('a stopped or failed fixture has no synthesis and is never rerouted',async()=>{
  const controller=new AbortController()
  const steps=[]
  for await(const step of run(sample,controller.signal,async()=>{})){
    steps.push(step.kind)
    if(step.kind==='delta')controller.abort()
  }
  assert.deepEqual(steps,['start','delta'])
  for (const pair of [['Analyst','Analyst'],['Analyst','unapproved']]){
    await assert.rejects(run({...sample,pair},new AbortController().signal).next(),/choice/)
  }
  await assert.rejects(async()=>{
    for await(const step of run(sample,new AbortController().signal,async()=>{throw Error('fixture lost')})){
      assert.notEqual(step.round,5)
    }
  },/fixture lost/)
})

test('demo exports carry labels and exclude file bodies',async()=>{
  const file={name:'plan.txt',text:'private body'}
  let answer=''
  for await(const event of run({...sample,files:[file]},new AbortController().signal,async()=>{})){
    if(event.kind==='delta')answer+=event.chunk
  }
  const chat={title:'<img>',turns:[{author:'Analyst',round:1,text:answer,files:[file.name]}]}
  for(const format of ['txt','md']){
    const text=exportChat(chat,format)
    assert.match(text,/Scripted demo/)
    assert.match(text,/plan.txt/)
    assert.doesNotMatch(text,/private body/)
    if(format==='md')assert.doesNotMatch(text,/<img>/)
  }
})

test('project capabilities grant only scoped explicit text selection, nested browsing and revoke on close',async t=>{
  const root=temp(t)
  fs.mkdirSync(path.join(root,'src'))
  fs.writeFileSync(path.join(root,'src','main.ts'),'const value = 3')
  fs.writeFileSync(path.join(root,'.env'),'a')
  fs.writeFileSync(path.join(root,'file.exe'),'a')
  fs.writeFileSync(path.join(root,'credentials.json'),'a')
  const project=new Projects()
  const folder=await project.open(root)
  assert.deepEqual(folder.entries.map(e=>e.name),['src'])
  const sub=await project.list(folder.entries[0].id)
  const id=sub.entries[0].id
  assert.equal((await project.read(id)).text,'const value = 3')
  await assert.rejects(project.read('../../package.json'))
  await assert.rejects(project.read(path.join(root,'src','main.ts')))
  await assert.rejects(preview(root,path.resolve(root,'../package.json')))
  project.clear()
  await assert.rejects(project.read(id))
})

test('junctions, hard links, sensitive content, binary files and oversize input fail closed',async t=>{
  const root=temp(t),outside=temp(t)
  const victim=path.join(outside,'private.md')
  fs.writeFileSync(victim,'outside')
  fs.symlinkSync(outside,path.join(root,'junction'),'junction')
  await assert.rejects(preview(root,path.join(root,'junction','private.md')))
  fs.linkSync(victim,path.join(root,'link.txt'))
  await assert.rejects(preview(root,path.join(root,'link.txt')))
  for(const content of ['api_key = "some-test-value"',Buffer.from([0,32,50]),'a'.repeat(196609)]){
    const p=path.join(root,'note.md')
    fs.writeFileSync(p,content)
    await assert.rejects(preview(root,p))
  }
  for(const name of ['.env','.ENV.example','key.pem','credentials.json','private-key.js','token.txt','secret.json','nul.txt','test.js:ads.txt','../x.md'])assert.equal(allowed(name),false)
})

test('history, rename, deletion and session-only preference persist through a bounded encrypted vault',t=>{
  const root=temp(t)
  // Fake the OS facility for the unit test only. Windows DPAPI runs in the packaged test.
  const mock={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s).reverse(),decryptString:b=>b.reverse().toString()}
  const service=vault(root,mock)
  const chat={mode:'arena',title:'A synthetic debate',id:crypto.randomUUID(),turns:[],updated:Date.now()}
  const state={theme:'dark',history:true,collapsed:false,chats:[chat],welcomed:true}
  service.save(state)
  assert.deepEqual(vault(root,mock).load(),state)
  chat.title='new name'
  service.save(state)
  assert.equal(service.load().chats[0].title,'new name')
  service.save({...state,chats:[]})
  assert.deepEqual(service.load().chats,[])
  service.save({...state,history:false})
  assert.deepEqual(service.load().chats,[])
  assert.throws(()=>clean({...state,chats:[{...chat,turns:[{author:'Anon'}]}]}))
  assert.throws(()=>vault(root,{isEncryptionAvailable:()=>false}).save(state))
})

test('HTTPS pairing exposes no bearer to the renderer and forgets revoked sessions',async()=>{
  let token,opened,expired=false
  const store={token:()=>token,secure:()=>true,remember:t=>{token=t},forget:()=>{token=null}}
  const open=async url=>{opened=url}
  const auth=account(store,open,async (route,body,t)=>{
    if(route==='pair')return {id:'a'.repeat(32),code:'FACE0001'}
    if(route==='exchange')return {token:'synthetic-bearer'}
    assert.equal(t,'synthetic-bearer')
    return expired?{state:'expired'}:{email:'test@example.test',plan:{status:'inactive'}}
  })
  assert.equal((await auth('pair')).state,'pending')
  assert.equal(opened,'https://sangramai.tech/desktop/connect#'+'a'.repeat(32))
  const result=await auth('exchange')
  assert.equal(result.state,'connected')
  assert.doesNotMatch(JSON.stringify(result),/synthetic-bearer/)
  expired=true
  assert.equal((await auth('status')).state,'expired')
  assert.equal(token,null)
  await auth('pair')
  await auth('logout')
  assert.equal((await auth('exchange')).state,'expired')
})

test('service failures and reconnection never imply account access',async()=>{
  let response
  const auth=account({token:()=>1},()=>{},async()=>{if(!response)throw Error('timeout');return response})
  assert.equal((await auth('status')).state,'offline')
  response={state:'limited'}
  assert.equal((await auth('status')).state,'limited')
  response={email:'synthetic@example.test',plan:{status:'trial'}}
  assert.equal((await auth('status')).state,'connected')
})

test('updates require a pinned signature, exact version, bytes, expiry and hash',async t=>{
  const root=temp(t)
  const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519')
  const data=Buffer.from('synthetic package')
  const manifest={platform:'win32-x64',version:'1.0.1',name:'Sangram-AI-Setup-v1.0.1-win-x64.exe',
    expires:Date.now()+120000,bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex')}
  const raw=JSON.stringify(manifest),sig=crypto.sign(null,Buffer.from(raw),privateKey).toString('base64')
  assert.throws(()=>verifyRelease(raw,sig,null,'1.0.0'))
  assert.throws(()=>verifyRelease(raw+' ',sig,publicKey,'1.0.0'))
  assert.throws(()=>verifyRelease(raw,sig,publicKey,'1.0.1'))
  assert.throws(()=>verifyRelease(raw,sig,publicKey,'unknown'))
  const expired=JSON.stringify({...manifest,expires:Date.now()-1})
  assert.throws(()=>verifyRelease(expired,crypto.sign(null,Buffer.from(expired),privateKey).toString('base64'),publicKey,'1.0.0'))
  const info=verifyRelease(raw,sig,publicKey,'1.0.0')
  const p=path.join(root,'test.bin')
  fs.writeFileSync(p,data)
  assert.ok(await verifyArtifact(p,info))
  fs.writeFileSync(p,Buffer.alloc(data.length))
  await assert.rejects(verifyArtifact(p,info))
})

test('offline sign-out forgets the local token and reports unconfirmed revocation',async()=>{
  let remembered=true
  const auth=account({token:()=>remembered?'fixture':null,forget:()=>{remembered=false}},
    async()=>{},async()=>{throw Error('offline')})
  assert.equal((await auth('logout')).state,'localLogout')
  assert.equal((await auth('status')).state,'guest')
  assert.equal(remembered,false)
})
