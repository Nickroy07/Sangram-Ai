// Public, revision-pinned ONNX weights only. No remote code or provider keys.
export const deviceModels = [
  { id:'smol135', name:'SmolLM2 135M', repo:'HuggingFaceTB/SmolLM2-135M-Instruct',
    revision:'12fd25f77366fa6b3b4b768ec3050bf629380bac', gpuMB:121, cpuMB:185 },
  { id:'smol360', name:'SmolLM2 360M', repo:'HuggingFaceTB/SmolLM2-360M-Instruct',
    revision:'a10cc1512eabd3dde888204e902eca88bddb4951', gpuMB:276, cpuMB:391 },
  { id:'qwen05', name:'Qwen2.5 0.5B', repo:'onnx-community/Qwen2.5-0.5B-Instruct',
    revision:'22942cb7d7ba4cc81bb4673549ca4d4614469b5e', gpuMB:491, cpuMB:795 },
  { id:'deepseek15', name:'DeepSeek R1 Distill Qwen 1.5B', repo:'onnx-community/DeepSeek-R1-Distill-Qwen-1.5B-ONNX',
    revision:'90c5edf28c2538b20f85a3c83e6413810b7579ee', gpuMB:1380 }
]

export async function supportsGPU() {
  try {
    const adapter = await navigator.gpu?.requestAdapter()
    return !!adapter?.features.has('shader-f16')
  } catch { return false }
}

export function devicePair(ids, gpu) {
  if (!Array.isArray(ids) || ids.length !== 2 || ids[0] === ids[1]) return null
  const models = ids.map(id => deviceModels.find(model => model.id === id))
  return models.every(model => model && (gpu || model.cpuMB)) ? models : null
}

export const stages = ['Opening arguments', 'Cross-examination', 'Rebuttal', 'Final positions']

// A short token limit can leave a partial sentence at the end of a reply.
export function deviceAnswer(raw) {
  const answer = raw.split('</think>').at(-1).split('<think>')[0].trim()
  if (!answer) throw new Error('Empty reply')
  const complete = answer.match(/^[\s\S]*[.!?।。！？](?=\s|$)/u)?.[0]
  return complete?.length >= 32 ? complete : answer
}

// Each speaker responds only to the other model's last completed round.
export async function deviceDebate(models, question, context, generate, report) {
  const messages = []
  const topic = (context.trim() ? 'Background: ' + context.trim() + '\n' : '') + question.trim()
  const directions = [
    ['Pick one practical approach and explain why.', 'Give a cautious answer. Describe the main risk.'],
    ['What practical problem does the other view overlook?', 'What risk does the other view overlook?'],
    ['Explain how to solve the main problem.', 'Suggest a safer alternative and why it helps.'],
    ['Recommend an action and name its main benefit.', 'Make your recommendation and explain one drawback.']
  ]
  const excerpt = m => Array.from(m.text).slice(0, 200).join('')
  for (let round = 1; round <= stages.length; round++) {
    const previous = messages.slice(-2)
    for (let slot = 0; slot < 2; slot++) {
      const speaker = 'AB'[slot]
      const modelName = models[slot].name
      report({ kind:'turn', round, speaker, modelName })
      const prompt = [previous.length && 'Other view: ' + excerpt(previous[1-slot]),
        topic, directions[round-1][slot] + ' Use two short sentences.'].filter(Boolean).join('\n')
      const text = await generate(slot, prompt, 64)
      const message = { round, speaker, modelName, text }
      messages.push(message)
      report({ kind:'reply', message })
    }
  }
  report({ kind:'synthesis' })
  const prompt = [topic, 'Two perspectives to consider:', ...messages.slice(-2).map(excerpt),
    'My question: ' + question.trim(), 'Give me a clear recommendation and explain the main trade-off in three sentences.'].join('\n')
  return generate(0, prompt, 116)
}
