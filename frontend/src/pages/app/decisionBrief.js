// Treat the current battle's transcript as the only source of navigable references.
const clean = value => typeof value === 'string' ? value.trim() : ''

export function decisionBrief(battle) {
  const raw = clean(battle.finalAnswer)
  const rows = Array.isArray(battle.messages) ? battle.messages : []
  const ids = new Map()
  const slots = new Set()
  let valid = Boolean(battle.id) && rows.length === 8
  for (const m of rows) {
    const key = m?.round + ':' + m?.speaker
    if (!clean(m?.id) || ids.has(m.id) || slots.has(key) || !clean(m.text) ||
        ![1,2,3,4].includes(m.round) || !['A','B'].includes(m.speaker) ||
        (m.battleId != null && m.battleId !== battle.id)) {
      valid = false
      continue
    }
    slots.add(key)
    ids.set(m.id,m)
  }
  const messages = valid ? [...ids.values()].sort((a,b)=>a.round-b.round || a.speaker.localeCompare(b.speaker)) : []
  const fallback = {
    answer:raw || 'No recommendation was returned.',
    outcome:!raw || !valid ? 'Insufficient evidence' : 'Recommendation for review',
    dissent:'', references:messages.slice(-2), messages,
  }
  if (!raw.startsWith('{')) return fallback
  // Structured answers are optional. Invalid references never turn into links.
  try {
    const data = JSON.parse(raw)
    const readable = clean(data.recommendation) || clean(data.answer)
    if (readable) fallback.answer = readable
    if (!valid || !readable || !clean(data.dissent) ||
        !['recommend','insufficient'].includes(data.outcome) ||
        !Array.isArray(data.messageIds) || !data.messageIds.length ||
        new Set(data.messageIds).size !== data.messageIds.length ||
        !data.messageIds.every(id=>ids.has(id))) {
      return {...fallback,outcome:'Insufficient evidence'}
    }
    return {...fallback,answer:readable, dissent:clean(data.dissent),
      outcome:data.outcome==='insufficient'?'Insufficient evidence':'Recommendation for review',
      references:[...new Set([...data.messageIds.map(id=>ids.get(id)),...messages.slice(-2)])]}
  } catch {
    return {...fallback,answer:'The summary was incomplete. Review the original replies below.',outcome:'Insufficient evidence'}
  }
}
