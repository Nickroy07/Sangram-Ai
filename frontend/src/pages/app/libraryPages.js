// Fetch successive owner-scoped pages so private search terms never enter request logs.
export async function allPages(read, active = () => true) {
  const rows = new Map()
  let total
  for (let page = 1; active(); page++) {
    const batch = await read(page, 20)
    if (!active()) return []
    if (!Array.isArray(batch.items)) throw Error('Invalid library response.')
    total ??= batch.total ?? batch.items.length
    const prior = rows.size
    for (const row of batch.items) rows.set(row.id, row)
    if (rows.size >= total) return Array.from(rows.values())
    if (rows.size === prior || batch.has_more === false || batch.hasMore === false)
      throw Error('Your library changed during loading. Refresh to see the latest records.')
  }
  return []
}

export function pageRows(rows, term, requested, status = 'All') {
  const query = term.trim().normalize().toLowerCase()
  const matches = rows.filter(r => (status === 'All' || status === r.status) &&
    [r.title,r.summary,r.question,r.finalAnswer,r.notes,...(r.models || r.fighters || [])]
      .some(value => typeof value === 'string' && value.normalize().toLowerCase().includes(query)))
  const pages = Math.max(1, Math.ceil(matches.length/20))
  const page = Math.max(1, Math.min(requested,pages))
  return {page, pages, total:matches.length, items:matches.slice((page-1)*20,page*20)}
}
