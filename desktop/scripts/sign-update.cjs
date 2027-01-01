'use strict'
const {createPrivateKey,sign,verify} = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const {PIN,verifyRelease,verifyArtifact} = require('../main/updates.cjs')

async function main() {
  if (process.env.SANGRAM_APPROVED_SIGNING!=='yes' || !PIN) throw Error('No release pin or approval')
  const filename=fs.realpathSync(process.env.SANGRAM_UPDATE_KEY_FILE)
  const root=fs.realpathSync(path.resolve(__dirname,'../..'))
  const rel=path.relative(root,filename)
  if (!path.isAbsolute(rel) && !rel.startsWith('..'+path.sep)) throw Error('Use external signing storage')
  const key=createPrivateKey(fs.readFileSync(filename))
  const seal=bytes=>sign(null,bytes,key)
  const probe=Buffer.from('desktop-signing-check')
  if (key.asymmetricKeyType!=='ed25519' || !verify(null,probe,PIN,seal(probe))) throw Error('Invalid signing key')
  if (process.argv[2]==='--check') return
  const file='release/build-manifest.json'
  const manifest=JSON.parse(fs.readFileSync(file,'utf8'))
  const {version,artifact:name,sha256,bytes}=manifest
  const raw=JSON.stringify({version,name,platform:'win32-x64',sha256,bytes,expires:Date.now()+7*86400000})
  const sig=seal(Buffer.from(raw)).toString('base64')
  const data=verifyRelease(raw,sig,PIN,process.argv[2])
  await verifyArtifact(path.join('release',data.name),data)
  fs.writeFileSync('release/update-'+version+'.json',JSON.stringify({raw,signature:sig}),{flag:'wx'})
  manifest.channel='private-review'
  manifest.signing='Authenticode and signed metadata checked by release pipeline'
  fs.writeFileSync(file,JSON.stringify(manifest,null,2)+'\n')
}
main().catch(()=>{console.error('Update signing blocked. Check authorization, key pin, version and package.');process.exitCode=1})
