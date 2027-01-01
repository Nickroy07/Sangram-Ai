'use strict'
const { verify,createHash } = require('node:crypto')
const { createReadStream } = require('node:fs')
// Set only at build time after an independent release-key ceremony.
const PIN = null
function verifyRelease(raw,signature,publicKey,installed) {
  if (!publicKey || typeof raw !== 'string' || raw.length>4096 || typeof signature !== 'string' ||
      !verify(null,Buffer.from(raw),publicKey,Buffer.from(signature,'base64'))) throw Error('signature')
  const data = JSON.parse(raw)
  if (!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(data.version) || data.platform!=='win32-x64' ||
      !/^[a-f0-9]{64}$/.test(data.sha256) || !Number.isSafeInteger(data.bytes) || data.bytes<=0 ||
      data.name!=='Sangram-AI-Setup-v'+data.version+'-win-x64.exe' || !Number.isFinite(data.expires) || data.expires<=Date.now()) throw Error('manifest')
  if (typeof installed!=='string' || !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(installed)) throw Error('installed version')
  const number = v => v.split('.').reduce((a,n)=>a*100000+Number(n),0)
  if (number(data.version)<=number(installed)) throw Error('rollback')
  return data
}
async function verifyArtifact(path,manifest) {
  let bytes = 0
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) {
    bytes += chunk.length
    if (bytes > manifest.bytes) throw Error('size')
    hash.update(chunk)
  }
  if (bytes !== manifest.bytes || hash.digest('hex') !== manifest.sha256) throw Error('checksum')
  return true
}
module.exports = { PIN,verifyRelease,verifyArtifact }
