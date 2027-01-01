'use strict'
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const textExtensions = new Set('js cjs mjs ts jsx tsx css scss html svg xml py rs go java kt rb swift php cs c cpp h md mdx txt csv sql toml yaml yml json diff patch'.split(' '))
const excluded = /^(?:\.|node_modules$|vendor$|build$|dist$|coverage$|target$|out$|__pycache__$)|(?:^|[-_. ])(?:env|secrets?|passwords?|private|cert|credentials?|id_rsa|tokens?|api[-_]?keys?|kubeconfig|auth|keystore|service[-_]?accounts?|npmrc|netrc)(?:[-_. ]|$)|[\\/:*?"<>|\x00-\x1f]|[. ]$|^(?:con|nul|prn|aux|com\d|lpt\d)(?:\.|$)/i
const sensitive = /-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gsk_|ghp_|sk-(?:proj-)?|AKIA|GOCSPX-|sk_live_|sk_test_)[\w-]{12,}|(?:secret|token|api[_-]?key|password|authorization|database_url)["']?\s*[:=]\s*["']?[^\s"']{6,}|(?:mongodb(?:\+srv)?|postgres(?:ql)?):\/\/[^/\s]+@/i
const allowed = name => !excluded.test(name) && textExtensions.has(path.extname(name).slice(1).toLowerCase())
function local(p) {
  return path.isAbsolute(p) && (process.platform !== 'win32' || /^[A-Za-z]:\\/.test(p))
}
function within(root, value) {
  const rel = path.relative(root,value)
  return rel && !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep)
}
async function checked(root, target, directory) {
  if (!local(target) || !within(root,target)) throw Error('scope')
  let here = root
  for (const piece of path.relative(root, target).split(path.sep)) {
    if (excluded.test(piece)) throw Error('blocked')
    here = path.join(here,piece)
    if ((await fs.lstat(here)).isSymbolicLink()) throw Error('link')
  }
  const canon = await fs.realpath(target)
  if (!within(root,canon) || path.relative(target,canon)) throw Error('scope')
  const stat = await fs.lstat(canon)
  if (directory ? !stat.isDirectory() : (!stat.isFile() || stat.nlink !== 1 || !allowed(path.basename(canon)) || stat.size > 196608)) throw Error('blocked')
  return stat
}
async function preview(root, target) {
  const initial = await checked(root,target,false)
  const handle = await fs.open(target,'r')
  try {
    const actual = await handle.stat()
    if (!actual.isFile() || actual.nlink !== 1 || actual.dev !== initial.dev || actual.ino !== initial.ino || actual.size > 196608) throw Error('changed')
    await checked(root,target,false)
    const data = Buffer.alloc(196609)
    const { bytesRead } = await handle.read(data,0,data.length,0)
    if (bytesRead >= data.length) throw Error('size')
    const text = new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(0,bytesRead))
    if (text.includes('\0') || sensitive.test(text)) throw Error('blocked')
    return { name:path.basename(target), text }
  } finally { await handle.close() }
}
class Projects {
  #root
  #entries = new Map()
  clear() { this.#root = undefined; this.#entries.clear() }
  async open(folder) {
    if (!local(folder) || (await fs.lstat(folder)).isSymbolicLink()) throw Error('folder')
    const root = await fs.realpath(folder)
    if (!local(root) || root === path.parse(root).root || excluded.test(path.basename(root)) ||
        path.relative(folder,root)) throw Error('folder')
    this.clear()
    this.#root = root
    return this.list(null)
  }
  async list(id) {
    const root = this.#root
    const folder = id === null ? root : this.#entries.get(id)
    if (!folder || !root) throw Error('scope')
    if (folder !== root) await checked(root,folder,true)
    if (path.relative(folder,await fs.realpath(folder)) || (await fs.lstat(folder)).isSymbolicLink()) throw Error('scope')
    const entries = []
    const dir = await fs.opendir(folder)
    for await (const file of dir) {
      if (file.isSymbolicLink() || excluded.test(file.name) || !(file.isDirectory() || file.isFile() && allowed(file.name))) continue
      if (entries.length >= 201) break
      entries.push({ name:file.name, directory:file.isDirectory(), id:randomUUID() })
    }
    if (root !== this.#root || this.#entries.size > 5000) throw Error('reopen')
    for (const item of entries) this.#entries.set(item.id,path.join(folder,item.name))
    entries.sort((a,b) => Number(b.directory)-Number(a.directory) || a.name.localeCompare(b.name))
    return { name:path.basename(folder), entries:entries.slice(0,200), truncated:entries.length > 200 }
  }
  async read(id) {
    if (!this.#entries.has(id)) throw Error('scope')
    return preview(this.#root,this.#entries.get(id))
  }
}
module.exports = { Projects,preview,allowed,within,local }
