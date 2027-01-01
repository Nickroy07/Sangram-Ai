'use strict'
const examples=[
  {title:'Weigh a decision',label:'Launch now or wait?',question:'Should we launch a small beta now or wait for a complete product?'},
  {title:'Challenge a plan',label:'A new pricing strategy',question:'Should our team choose a monthly subscription or usage-based pricing?'},
  {title:'Review code',label:'A safer retry policy',question:'How can we make retries safer when a payment request times out?'}
]
const stages=['Opening arguments','Cross-examination','Rebuttal','Final positions','Synthesis']
function contextFor(files){return files.map(f=>'['+f.name+']\n'+f.text).join('\n\n')}
function exportChat(chat,format){
  const md=format==='md'
  const fmt=s=>md?s.replace(/[\\<>&*_[\]()#!|~\x60]/g,'\\$&'):s
  return [(md?'# ':'')+fmt(chat.title),'Sangram AI Desktop · Free Arena',
    ...chat.turns.map(t=>(md?'## ':'')+t.author+(t.round&&t.round<5?' · '+stages[t.round-1]:'')+'\n\n'+fmt(t.text)+(t.files.length?'\n\nContext files: '+fmt(t.files.join(', ')):''))
  ].join('\n\n')
}
module.exports={examples,stages,contextFor,exportChat}
