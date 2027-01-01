import { env, pipeline } from '@huggingface/transformers'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import { devicePair, supportsGPU, deviceDebate, deviceAnswer } from './device'

env.useBrowserCache = typeof caches !== 'undefined'
env.useWasmCache = false
Object.assign(env.backends.onnx.wasm, {
  numThreads:1, proxy:false,
  wasmPaths:{ mjs:new URL(mjs, self.location.href).href, wasm:new URL(wasm, self.location.href).href }
})

const send = message => self.postMessage(message)
const engines = []
let models
let phase = 'idle'

async function load({ ids, gpu, cachedOnly }) {
  models = devicePair(ids, gpu)
  if (!models || (gpu && !await supportsGPU())) throw new Error('Unsupported pair')
  const files = models.map(m => 'https://huggingface.co/' + m.repo + '/resolve/' + m.revision + '/')
  // Transformers checks its URL cache before the local and remote loaders.
  // In cache-only mode a miss is a local 404, including optional configs.
  env.allowLocalModels = cachedOnly
  env.fetch = (url, init = {}) => {
    if (cachedOnly) return Promise.resolve(new Response(null, { status:404 }))
    if (phase !== 'loading' || !files.some(base => String(url).startsWith(base)) ||
        !['GET','HEAD'].includes(init.method || 'GET')) throw new Error('Unexpected asset')
    return fetch(url, { ...init, credentials:'omit', referrerPolicy:'no-referrer' })
  }
  for (const model of models) {
    send({ kind:'loading', name:model.name })
    let last = -1
    const engine = await pipeline('text-generation', model.repo, {
      revision:model.revision, device:gpu ? 'webgpu' : 'wasm', dtype:gpu ? 'q4f16' : 'q4',
      local_files_only:cachedOnly,
      progress_callback(event) {
        if (event.status !== 'progress' || !event.file?.endsWith('.onnx')) return
        const percent = Math.floor(event.progress)
        if (Number.isFinite(percent) && percent > last) {
          send({ kind:'loading', name:model.name, percent })
          last = percent
        }
      }
    })
    engines.push(engine)
  }
  // The caller only sends the question after both downloads and initialization.
  self.fetch = async () => { throw new Error('Offline generation') }
  phase = 'ready'
  send({ kind:'ready' })
}

async function generate(slot, prompt, maxTokens) {
  const engine = engines[slot]
  const chat = [{ role:'user', content:prompt }]
  if (models[slot].id.startsWith('smol')) {
    chat.unshift({ role:'system', content:'Give concise practical advice. Answer the question directly.' })
  }
  let input = engine.tokenizer.apply_chat_template(chat,
    { tokenize:false, add_generation_prompt:true })
  if (models[slot].id === 'deepseek15') {
    input = input.replace(/<think>\s*$/, '') + '<think>\n\n</think>\n\n'
  }
  const [result] = await engine(input, { max_new_tokens:maxTokens, return_full_text:false,
    do_sample:false, repetition_penalty:1.12 })
  return deviceAnswer(result.generated_text)
}

self.onmessage = async ({ data }) => {
  try {
    if (phase === 'idle' && data.kind === 'load') {
      phase = 'loading'
      await load(data)
    } else if (phase === 'ready' && data.kind === 'run') {
      phase = 'running'
      const finalAnswer = await deviceDebate(models, data.question, data.context, generate, send)
      send({ kind:'done', finalAnswer })
    }
  } catch (error) {
    // Never log prompts, generated text, model download URLs or session data.
    send({ kind:'failed', phase, errorType:error.name })
  }
}
