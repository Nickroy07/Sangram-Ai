import React, { useEffect, useState } from 'react'
import { battlesApi } from '../../services/api'

export function useCloudCapacity(enabled) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState(null)
  useEffect(() => {
    setState(null)
    if (!enabled) return
    let active = true
    let timer
    const check = async () => {
      if (document.hidden) return
      try {
        const data = await battlesApi.capacity()
        if (!active) return
        if (!Number.isInteger(data.accountRemaining) || !Number.isInteger(data.siteRemaining) ||
            !Number.isInteger(data.retryIn) || data.retryIn < 0) throw new Error('Invalid capacity')
        const next = Date.now() + data.retryIn * 1000
        setState({ ...data, next })
        if (data.retryIn) timer = window.setTimeout(check, data.retryIn * 1000 + 500)
      } catch { if (active) setState({ error:true }) }
    }
    function refresh() {
      window.clearTimeout(timer)
      if (!document.hidden) setAttempt(v => v + 1)
    }
    check()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [attempt, enabled])
  return { state, ready:!enabled || (state?.reason === null && state.accountRemaining > 0 && state.siteRemaining > 0),
    retry:() => setAttempt(v => v + 1) }
}

export function CloudCapacity({ capacity }) {
  const { state, retry } = capacity
  const reasons = { busy:'Another cloud battle is running.', cooldown:'The free models are cooling down.',
    account:'You’ve used both cloud battles.', shared:'All shared slots are in use.' }
  return <div role="status" className="aw-limit">
    {!state ? 'Checking free capacity…' : state.error ? <>
      Could not check cloud availability. <button type="button" onClick={retry}>Try again</button>
    </> : <>
      <strong>{state.accountRemaining} of {state.accountLimit} left for you</strong>
      <span> · {state.siteRemaining} of {state.siteLimit} left sitewide · Rolling 24 hours</span>
      {state.reason && <p>{reasons[state.reason]} {state.reason === 'busy' ? 'Checking again shortly.' :
        'Next check ' + new Date(state.next).toLocaleString(undefined, {weekday:'short',hour:'numeric',minute:'2-digit',second:'2-digit'}) + '.'}
        {' '}Try On this device while you wait.</p>}
    </>}
  </div>
}
