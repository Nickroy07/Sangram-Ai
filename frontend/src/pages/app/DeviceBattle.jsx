import React, { useEffect, useRef, useState } from 'react'
import { StudioIcon } from '../../components/ArenaStudio'
import { BattleComparison } from '../../components/Comparison'
import { deviceModels, devicePair, supportsGPU, stages } from './device'

export function DeviceBattle({ question, context, valid, busy, setBusy }) {
  const [gpu, setGpu] = useState(null)
  const [cpu, setCpu] = useState(false)
  const [ids, setIds] = useState(['smol360', 'smol135'])
  const [cachedOnly, setCachedOnly] = useState(false)
  const [consent, setConsent] = useState(false)
  const [status, setStatus] = useState('')
  const [messages, setMessages] = useState([])
  const [finalAnswer, setFinal] = useState('')
  const [topic, setTopic] = useState('')
  const worker = useRef(null)
  const accelerated = gpu && !cpu
  const models = devicePair(ids, accelerated)
  const supported = typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined'
  const size = models?.reduce((sum, m) => sum + (accelerated ? m.gpuMB : m.cpuMB), 30)
  useEffect(() => {
    let active = true
    supportsGPU().then(ok => { if (active) setGpu(ok) })
    return () => {
      active = false
      worker.current?.terminate()
      worker.current = null
    }
  }, [])

  function choose(slot, id) {
    setIds(ids[1-slot] === id ? [...ids].reverse() : ids.map((value, i) => slot === i ? id : value))
    setConsent(false)
    setStatus('')
  }
  function stop(message) {
    worker.current?.terminate()
    worker.current = null
    setBusy(false)
    setConsent(false)
    setStatus(message)
  }
  function start() {
    if (!valid || !models || !consent || busy || worker.current || !supported || gpu === null) return
    setBusy(true)
    setTopic(question)
    setMessages([])
    setFinal('')
    setStatus('Starting the local engine…')
    const loadFailed = cachedOnly ? 'Could not load this pair from cache. Choose previously downloaded models or allow downloads.'
      : 'Could not load the models. Check your connection, available memory and browser storage. Try the small pair or CPU mode.'
    try {
      const session = new Worker(new URL('./device-worker.js', import.meta.url), { type:'module' })
      worker.current = session
      session.onerror = () => { if (worker.current === session) stop(loadFailed) }
      session.onmessage = ({ data }) => {
        if (worker.current !== session) return
        switch (data.kind) {
          case 'loading':
            setStatus('Loading ' + data.name + (data.percent === undefined ? '…' : ' · ' + data.percent + '%'))
            break
          case 'ready': session.postMessage({ kind:'run', question, context }); break
          case 'turn': setStatus('Round ' + data.round + ' / 4 · ' + data.modelName + ' is writing…'); break
          case 'reply': setMessages(old => [...old, data.message]); break
          case 'synthesis': setStatus('Speaker A is combining both positions…'); break
          case 'done':
            setFinal(data.finalAnswer)
            stop('Complete · Only in this tab')
            break
          case 'failed':
            stop(data.phase === 'running'
              ? 'Generation stopped on this device. Try a shorter question or a smaller model.' : loadFailed)
            break
        }
      }
      session.postMessage({ kind:'load', ids, gpu:accelerated, cachedOnly })
    } catch { stop(loadFailed) }
  }

  return <>
    <fieldset className="aw-local" disabled={busy}>
      <legend className="aw-sr">On-device model pair</legend>
      <div className="aw-models">
        {['A','B'].map((letter, slot) => <div className="aw-model" key={letter}>
          <div className="aw-model-heading"><strong>Speaker {letter}</strong>
            <span>{slot ? 'Challenges the case' : 'Writes the synthesis'}</span></div>
          <label className="aw-select">
            <span className="aw-sr">Local model {letter}</span>
            <select value={ids[slot]} onChange={e => choose(slot, e.target.value)}>
              {deviceModels.map(m => <option key={m.id} value={m.id} disabled={!accelerated && !m.cpuMB}>
                {m.name}{!accelerated && !m.cpuMB ? ' · GPU required' : ''}
              </option>)}
            </select>
            <StudioIcon name="chevron" size={16}/>
          </label>
        </div>)}
        <button className="aw-swap" aria-label="Swap local models" type="button" onClick={() => choose(0, ids[1])}>⇄</button>
      </div>
      <div className="aw-limit">
        {!supported ? <strong>This browser needs Web Workers and WebAssembly.</strong>
          : gpu === null ? <span>Checking your device…</span> : <>
            <strong>{accelerated ? 'WebGPU' : 'CPU'} · {cachedOnly ? 'Cached files only' : 'About ' + size + ' MB on first use'}</strong>
            <p>{models?.map(m => m.name).join(' vs ')}</p>
            <p>Small models give shorter, less reliable answers. Four rounds can take several minutes and use memory and battery. Keep this tab open.</p>
            {!accelerated && <p>DeepSeek R1 Distill Qwen 1.5B requires WebGPU with shader-f16.</p>}
            {gpu && <button type="button" onClick={() => {
              setCpu(!cpu)
              if (ids.includes('deepseek15')) setIds(['smol360','smol135'])
              setConsent(false)
              setStatus('')
            }}>Use {cpu ? 'WebGPU' : 'CPU'} instead</button>}
          </>}
      </div>
      <label className="aw-consent">
        <input type="checkbox" checked={cachedOnly} onChange={e => {
          setCachedOnly(e.target.checked)
          setConsent(false)
          setStatus('')
        }}/>
        <span>Use cached models only. Stop if model files are missing.</span>
      </label>
      <label className="aw-consent">
        <input type="checkbox" checked={consent} disabled={!supported || !models || gpu === null}
          onChange={e => setConsent(e.target.checked)}/>
        <span>{cachedOnly ? 'Run the cached models on my device.' :
          'I agree to download and cache these models from Hugging Face, which sees my IP address.'}{' '}
          My question, files and answers stay in this tab. Nothing is saved to cloud history.</span>
      </label>
    </fieldset>
    <div className="aw-actions aw-local-run">
      <span role="status">{status}</span>
      {busy ? <button type="button" className="aw-primary" onClick={() => stop('Stopped · No cloud battle used')}>Stop</button>
        : <button type="button" className="aw-primary" disabled={!consent || !valid || !models} onClick={start}>
          Start on device <StudioIcon name="arrow"/>
        </button>}
    </div>
    {messages.length > 0 && <section className="aw-local-results">
      <h2>{topic}</h2>
      {stages.map((stage, i) => messages.length > i*2 && <section key={stage}>
        <h3>{i+1} · {stage}</h3>
        {messages.slice(i*2, i*2+2).map(m => <div key={m.speaker}>
          <strong>{m.speaker} · {m.modelName}</strong><p>{m.text}</p>
        </div>)}
      </section>)}
      {finalAnswer && <>
        <h3>Final synthesis · {messages[0].modelName}</h3><p>{finalAnswer}</p>
        <BattleComparison battle={{status:'completed', messages, finalAnswer}}/>
      </>}
      {!busy && <button type="button" onClick={() => { setMessages([]); setFinal(''); setStatus('') }}>Clear results</button>}
    </section>}
  </>
}
