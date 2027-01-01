const fs = require('node:fs')
const path = require('node:path')
const list = ['react','react-dom','scheduler','lucide-react','@fontsource-variable/inter','@fontsource-variable/space-grotesk','electron']
const notices = list.map(name => {
  const dir = path.join('node_modules',name)
  const pkg = JSON.parse(fs.readFileSync(path.join(dir,'package.json')))
  const license = fs.readdirSync(dir).find(file => /^(LICENSE|OFL)(\.txt|\.md)?$/i.test(file))
  if (!license) throw Error('License missing for ' + name)
  return name + ' ' + pkg.version + '\n' + fs.readFileSync(path.join(dir,license),'utf8')
})
fs.mkdirSync('generated',{recursive:true})
fs.writeFileSync('generated/THIRD_PARTY_NOTICES.txt', 'Sangram AI Desktop\nChromium notices are distributed as LICENSES.chromium.html beside the app.\n\n'+notices.join('\n\n-----\n\n'))
