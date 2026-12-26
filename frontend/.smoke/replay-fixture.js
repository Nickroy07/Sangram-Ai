// Fictional replay. Each message has two chunks and a distinct ID.
export function fixture(id='luma') {
  const fighters = ['ember','nemotron'].map((modelId,i)=>({ modelId, speaker:'AB'[i],
    name:['Muse Ember 1.1','Nemotron 3 Ultra'][i], provider:'OpenRouter', modelLabel:modelId }))
  const initial={id,question:'Should Luma open a library? ('+id+')',status:'running',fighters,
    messages:[],roundSummaries:[],source:'local-mock'}
  const events=[], messages=[]
  const lines=[
    'A library gives students a quiet refuge.', 'A garden provides shade for everyone.',
    'Books are useful even in winter.', 'A greenhouse could serve year-round.',
    'Free classes need a room.', 'A garden can host outdoor lessons.',
    'Start with a small reading room.', 'Leave space for a courtyard garden.'
  ]
  for (let round=1;round<=4;round++) {
    const stageKey=['opening','counter','rebuttal','final'][round-1]
    const stageLabel=['Opening','Counterarguments','Rebuttals','Final positions'][round-1]
    events.push(['battle.stage',{round,stageKey}])
    for (const {speaker,modelId,name,provider,modelLabel} of fighters) {
      const messageId=id+'-'+round+speaker, text=lines[messages.length]
      const meta={challenges:round>1?lines[(round-2)*2+(speaker==='A'?1:0)]:null,contention:null,converging:round===4}
      messages.push({id:messageId,round,stageKey,stageLabel,speaker,modelId,modelName:name,provider,modelLabel,text,...meta})
      events.push(['battle.message.start',{messageId,speaker,modelId,stageLabel}],
        ['battle.message.chunk',{messageId,delta:text.slice(0,8)}],
        ['battle.message.chunk',{messageId,delta:text.slice(8)}],
        ['battle.message.done',{messageId,...meta}])
    }
  }
  const final={finalAnswer:'Open a reading room with a courtyard garden.',agreement:{score:null},insights:{a:lines[6],b:lines[7]}}
  events.push(['battle.synthesis.start',{status:'synthesizing'}],['battle.final',final],['battle.done',{battleId:id}])
  return {events,initial,completed:{...initial,messages,...final,status:'completed'}}
}
export function wire(events) {
  return events.map(([name,data])=>'event: '+name+'\ndata: '+JSON.stringify(data)+'\n\n').join('')
}
export function dispatch(source,events) {
  for (const block of wire(events).trim().split('\n\n')) {
    const [type,data]=block.split('\n')
    source.listeners[type.slice(7)]({data:data.slice(6)})
  }
}
