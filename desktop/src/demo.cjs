'use strict'
const models=['Analyst','Challenger','Strategist']
const examples=[
  {title:'Weigh a decision',label:'Launch now or wait?',question:'Should we launch a small beta now or wait for a complete product?'},
  {title:'Challenge a plan',label:'A new pricing strategy',question:'Should our team choose a monthly subscription or usage-based pricing?'},
  {title:'Review code',label:'A safer retry policy',question:'How can we make retries safer when a payment request times out?'}
]
const stages=['Opening arguments','Cross-examination','Rebuttal','Final positions','Synthesis']
const scripts=[
  [
    ['Launch a small, invite-only beta. A narrow audience can reveal which part of the workflow people actually use before the team invests in polish.',
     'Wait until the core journey is reliable. Losing a first project or getting stuck during setup can erase trust before anyone sees the value.'],
    ['What would another week of internal testing tell us about whether customers return for a second session?',
     'How will the team distinguish low demand from friction caused by unfinished onboarding?'],
    ['Observe the first session with permission and separate task completion from a voluntary return visit.',
     'A small launch becomes defensible if recovery, support and a rollback are already in place.'],
    ['Invite one small cohort and watch the core action from start to finish.',
     'Gate the invitation on a successful recovery drill. Do not expand until critical failures are resolved.'],
    'Run a private beta after a recovery drill. Track first-task completion separately from repeat use. The trade-off is speed versus trust. Whether early users will return is still unknown, so make that the next decision point.'
  ],
  [
    ['A monthly subscription makes costs predictable. It fits teams that use the product regularly.',
     'Usage pricing lets occasional users pay for the work they actually do, but it makes the final bill less predictable.'],
    ['Can a customer estimate the cost of a typical task before committing to it?',
     'Would a quiet month make a recurring fee feel wasteful?'],
    ['A spending ceiling would reduce surprise costs. It would also require a clear stop when the ceiling is reached.',
     'A small included allowance might help, provided the product can show consumption before each task.'],
    ['Test a capped subscription with frequent users.','Keep a usage option for occasional users until willingness to pay is understood.'],
    'Compare both plans with example workloads before publishing a price. Frequent users may value predictability while occasional users may value flexibility. The missing evidence is how often each group returns.'
  ],
  [
    ['Retrying can recover a transient network failure, provided the operation is idempotent.',
     'A timeout does not prove the payment failed. A second write may duplicate the charge.'],
    ['Can the server identify the original operation after the client reconnects?',
     'What happens if the first transaction succeeds after the status check?'],
    ['Persist the operation ID before dispatch. Use it for both status queries and any permitted retry.',
     'Enforce uniqueness on the server and reconcile ambiguous outcomes before authorizing a new attempt.'],
    ['Permit a bounded retry only with the original operation ID.',
     'If the provider cannot guarantee deduplication, stop and ask for review.'],
    'Check the payment status first. If the provider supports idempotency, retry with the same persisted key and a strict attempt limit. Otherwise stop for manual reconciliation. A timeout alone cannot tell you whether the charge succeeded.'
  ],
  [
    ['Start with one reversible experiment and agree in advance on what would count as success.',
     'First identify who bears the downside if the assumption is wrong. A small test may still be costly to reverse.'],
    ['Which observable outcome would change the decision?', 'Could a short trial miss a longer-term consequence?'],
    ['Use a limited scope and a fixed review date to reduce uncertainty.','Assign someone to monitor consequences after the trial ends.'],
    ['Test one assumption with a clear stop condition.','Proceed only when the downside is bounded and understood.'],
    'Write down the decision, the strongest objection and a reversible next step. Define what would cause you to stop. This is a sample decision framework. No live analysis of your question was performed.'
  ]
]
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms))
async function* run({mode,pair,question,files},signal,wait=delay) {
  if(!['arena','chat'].includes(mode)||pair.length!==2||pair[0]===pair[1]||!pair.every(x=>models.includes(x))) throw Error('choice')
  const i=examples.findIndex(e=>e.question===question)
  const story=scripts[i<0?3:i]
  const steps=[]
  const note=files.length?'Local context selected: '+files.map(x=>x.name+' ('+x.text.split(/\r?\n/).length+' lines)').join(', ')+'. This demo does not analyze files.\n\n':''
  if(mode==='chat') {
    const j=models.indexOf(pair[0])
    steps.push([0,pair[0],note+(j===2?story[4]:story[0][j]+'\n\n'+story[3][j])])
  } else {
    for(let n=0;n<4;n++) for(let side=0;side<2;side++) steps.push([n+1,pair[side],(n+side===0?note:'')+story[n][side]])
    steps.push([5,'Synthesis',story[4]])
  }
  for(const [round,author,text] of steps) {
    if(signal.aborted)return
    yield {kind:'start',round,author}
    for(const chunk of text.match(/.{1,18}(\s+|$)|\S{1,18}/gs) || []) {
      await wait(62)
      if(signal.aborted)return
      yield {kind:'delta',chunk}
    }
    yield {kind:'end'}
  }
}
function exportChat(chat,format) {
  const md=format==='md'
  const fmt=s=>md?s.replace(/[\\<>&*_[\]()#!|~\x60]/g,'\\$&'):s
  return [(md?'# ':'')+fmt(chat.title),'Sangram AI Desktop · Scripted demo · No live AI',
    ...chat.turns.map(t=>(md?'## ':'')+t.author+(t.round?' · '+stages[t.round-1]:'')+'\n\n'+fmt(t.text)+(t.files.length?'\n\nLocal file names: '+fmt(t.files.join(', ')):''))
  ].join('\n\n')
}
module.exports={models,examples,stages,run,exportChat}
