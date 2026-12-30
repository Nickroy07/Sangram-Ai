// Keep in sync with FREE_BETA.md and backend/app/services/model_gateway.py.
const free = {
  gemma: 'google/gemma-4-26b-a4b-it:free',
  nemotron_lightning: 'nvidia/nemotron-3.5-lightning:free',
}

export function freePair(catalog) {
  if (!Array.isArray(catalog)) return []
  if (catalog.some(m => m?.provider === 'Groq')) {
    const pair = [['oss120', 'openai/gpt-oss-120b'], ['oss20', 'openai/gpt-oss-20b']]
      .map(([id, apiModel]) => catalog.find(m => m?.id === id && m.provider === 'Groq' &&
        m.apiModel === apiModel && m.is_available === true))
    return catalog.length === 2 && pair.every(Boolean) ? pair : []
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
  if (models.length !== 2) return []
  const ids = models.map(m => m.id)
  for (const [a, b] of [draft, saved || []]) {
    if (ids.includes(a)) return [a, ids.find(id => id !== a)]
    if (ids.includes(b)) return [ids.find(id => id !== b), b]
  }
  return ids
}

export function chooseModel(order, slot, id) {
  return order.length === 2 && order[1 - slot] === id ? [order[1], order[0]] : order
}

export function draftLimits(question, context) {
  const length = Array.from(question.trim()).length
  const contextLength = Array.from(context).length
  return {length, contextLength, valid: length >= 10 && length <= 1000 && contextLength <= 4000}
}
