// Keep in sync with FREE_BETA.md and backend/app/services/model_gateway.py.
const free = {
  gemma: 'google/gemma-4-26b-a4b-it:free',
  nemotron_lightning: 'nvidia/nemotron-3.5-lightning:free',
}

const groqModels = new Map([
  ['oss120', 'openai/gpt-oss-120b'],
  ['oss20', 'openai/gpt-oss-20b'],
  ['qwen27', 'qwen/qwen3.8-27b'],
])

export function freePair(catalog) {
  if (!Array.isArray(catalog)) return []
  if (catalog.some(m => m?.provider === 'Groq')) {
    const byId = new Map()
    for (const m of catalog) {
      if (m?.provider !== 'Groq' || !groqModels.has(m.id) || byId.has(m.id) ||
          m.apiModel !== groqModels.get(m.id) || typeof m.is_available !== 'boolean') return []
      byId.set(m.id, m)
    }
    const allowed = Array.from(groqModels.keys(), id => byId.get(id)).filter(m => m?.is_available)
    return allowed.length >= 2 ? allowed : []
  }
  const pair = []
  for (const [id, apiModel] of Object.entries(free)) {
    const matches = catalog.filter(m => m?.id === id)
    const m = matches[0]
    if (matches.length !== 1 || m.provider !== 'OpenRouter' ||
        m.apiModel !== apiModel || m.is_available !== true) return []
    pair.push(m)
  }
  return pair
}

export function initialOrder(models, draft = [], saved = []) {
  if (models.length < 2) return []
  const ids = models.map(m => m.id)
  for (const [a, b] of [draft, saved || []]) {
    if (ids.includes(a) && ids.includes(b) && a !== b) return [a, b]
    if (ids.includes(a)) return [a, ids.find(id => id !== a)]
    if (ids.includes(b)) return [ids.find(id => id !== b), b]
  }
  return ids.slice(0, 2)
}

export function chooseModel(order, slot, id, models = []) {
  if (order.length !== 2 || ![0, 1].includes(slot)) return order
  if (order[1 - slot] === id) return [order[1], order[0]]
  if (!models.some(m => m.id === id && m.is_available === true)) return order
  return order.map((current, i) => i === slot ? id : current)
}

export function draftLimits(question, context) {
  const length = Array.from(question.trim()).length
  const contextLength = Array.from(context).length
  return {length, contextLength, valid: length >= 10 && length <= 1000 && contextLength <= 4000}
}
