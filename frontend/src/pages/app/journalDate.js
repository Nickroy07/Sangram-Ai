export function todayIn(zone,now) {
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now)
  return ['year','month','day'].map(type=>parts.find(x=>x.type===type).value).join('-')
}

export function readEntry(text) {
  if(!text?.startsWith('journal-v1:')) return null
  try {
    const value=JSON.parse(text.slice('journal-v1:'.length))
    if (!['decision','outcome','zone','review'].every(k=>typeof value[k]==='string')) return null
    todayIn(value.zone,new Date())
    return value
  } catch { return null }
}
