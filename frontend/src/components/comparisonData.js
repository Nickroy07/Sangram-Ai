export function openingComparison(battle) {
  if (battle.status !== 'completed' || !battle.finalAnswer?.trim()) return null
  const rows = ['A','B'].map(speaker => battle.messages.find(m => m.round === 1 && m.speaker === speaker))
  if (!rows.every(m => m?.text?.trim())) return null
  return [...rows.map(m => [m.modelName + ' opening', m.text]), ['Debate synthesis', battle.finalAnswer]]
}
