const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const {execFileSync} = require('node:child_process')
const pkg = require('../package.json')
const name = 'Sangram-AI-Setup-v'+pkg.version+'-win-x64.exe'
const file = path.join('release',name)
const sha = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const sha256 = sha(file)
let commit = null
try { commit = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim() } catch {}
const manifest = { product:'Sangram AI Desktop',edition:"Founder's Edition",version:pkg.version,platform:'win32',arch:'x64',
  artifact:name,sha256,bytes:fs.statSync(file).size,created:new Date().toISOString(),commit,
  lockSHA256:sha('package-lock.json'),asarSHA256:sha('release/win-unpacked/resources/app.asar'),
  node:process.version,packages:pkg.devDependencies,channel:'testing-only',signing:'unverified — do not distribute',automaticUpdates:false }
fs.writeFileSync(file+'.sha256',sha256+'  '+name+'\n')
fs.writeFileSync('release/build-manifest.json',JSON.stringify(manifest,null,2)+'\n')
fs.copyFileSync('generated/THIRD_PARTY_NOTICES.txt','release/THIRD_PARTY_NOTICES.txt')
console.log(name,sha256)
