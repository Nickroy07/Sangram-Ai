import {memoDocument} from '../frontend/src/pages/app/memoDocument.js'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,rmSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'

const dir=mkdtempSync(join(tmpdir(),'memo-'))
const file=join(dir,'memo.html')
const pdf=join(dir,'print.pdf')
const chrome=(...args)=>execFileSync('google-chrome',['--headless=new','--disable-background-networking','--no-pdf-header-footer','--host-resolver-rules=MAP * ~NOTFOUND',...args,pathToFileURL(file).href],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:30000})
try {
  for(const n of [1,120]) {
    const answer='निर्णय पर विचार करें। '.repeat(n)+' https://example.invalid/'+ 'a'.repeat(n*15)
    const html=memoDocument({question:'OMITTED',answer},{answer:true})
    assert(!html.includes('OMITTED'))
    writeFileSync(file,html)
    chrome('--print-to-pdf='+pdf)
    assert(statSync(pdf).size>1000)
    // Count uncompressed page objects from this Chromium print job only.
    const pages = (readFileSync(pdf,'latin1').match(/\/Type\s*\/Page\b/g)||[]).length
    assert(n===1?pages===1:pages>1)
    for(const width of [320,1440]) {
      // Inspect the actual exported markup in a script-enabled local test wrapper only.
      const wrapper='<body><iframe style="width:'+width+'px;height:760px;border:0" srcdoc="'+html.replaceAll('&','&amp;').replaceAll('"','&quot;')+'"></iframe><script>onload=()=>{const d=document.querySelector("iframe").contentDocument;document.body.dataset.result=d.body.innerText.includes("निर्णय")&&d.documentElement.scrollWidth<=d.documentElement.clientWidth?"fits":"overflow"}</script>'
      writeFileSync(file,wrapper)
      assert(chrome('--dump-dom').includes('data-result="fits"'))
      console.log('PASS memo width='+width,'length='+n,'pages='+pages,'hidden fields absent')
    }
  }
} finally {rmSync(dir,{recursive:true,force:true})}
