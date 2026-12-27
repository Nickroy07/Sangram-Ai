// Match only text actually present in this battle. A reply is not independent proof.
const norm = value => (typeof value === 'string' ? value : '').normalize().trim().replace(/\s+/g,' ').toLowerCase()

export function reviewPositions(brief) {
  return brief.messages.map(source => {
    const words = norm(source.text)
    const repeated = brief.messages.some(m=>m.speaker!==source.speaker && norm(m.text)===words)
    const replies = brief.messages.filter(m=>{
      const quoted = norm(m.challenges).replace(/(?:…|\.\.\.)$/, '').trim()
      return m.round===source.round+1 && m.speaker!==source.speaker && quoted && words.startsWith(quoted)
    })
    const carried = brief.messages.some(m=>m.speaker===source.speaker && m.round===4 &&
      source.round<4 && norm(m.text)===words)
    return {source, replies, repeated, carried}
  })
}
