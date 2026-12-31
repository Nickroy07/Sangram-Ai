import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { battlesApi } from '../../services/api'

const messages = {
  account: 'You’ve used your free battle for this 24-hour window.',
  site: 'All four sitewide battles have been used.',
  busy: 'Another battle is using the free models.'
}

function limitFrom(value) {
  if (!Object.hasOwn(messages, value?.reason)) return null
  const time = Date.parse(value.retryAt)
  return { reason: value.reason, time: Number.isFinite(time) ? time : null }
}

export function useBattleCapacity(enabled) {
  const [limit, setLimit] = useState(null)
  const [checking, setChecking] = useState(false)
  const [unconfirmed, setUnconfirmed] = useState(false)
  const generation = useRef(0)

  const refresh = useCallback(async () => {
    const ticket = ++generation.current
    setChecking(true)
    try {
      const result = await battlesApi.capacity()
      if (ticket !== generation.current) return
      const next = limitFrom(result)
      if (!next && result?.reason !== null) throw new Error('Unknown availability')
      setLimit(next)
      setUnconfirmed(false)
    } catch {
      // A failed advisory request must not permanently block a valid submission.
      if (ticket === generation.current) {
        setLimit(null)
        setUnconfirmed(true)
      }
    } finally {
      if (ticket === generation.current) setChecking(false)
    }
  }, [])

  useEffect(() => {
    if (enabled) refresh()
    return () => { generation.current++ }
  }, [enabled, refresh])

  useEffect(() => {
    if (!enabled || !limit?.time) return
    // One check on expiry. A busy arena requires an explicit recheck.
    if (limit.reason === 'busy') return
    const delay = limit.time - Date.now()
    if (delay <= 0 || delay > 86460000) return
    const timer = setTimeout(refresh, delay + 1000)
    return () => clearTimeout(timer)
  }, [enabled, limit, refresh])

  function denied(details) {
    const next = limitFrom(details)
    if (!enabled || !next) return false
    generation.current++
    setChecking(false)
    setUnconfirmed(false)
    setLimit(next)
    return true
  }
  return { limit: enabled ? limit : null, checking: enabled && checking,
    unconfirmed: enabled && unconfirmed, refresh, denied }
}

export function CapacityNotice({ capacity }) {
  const { limit, checking, refresh, unconfirmed } = capacity
  if (!limit) return checking || unconfirmed ? <p className="sg-availability" role="status">
    {checking ? 'Checking free slots…' : 'Availability will be checked when you submit.'}
  </p> : null
  const time = limit.time && new Date(limit.time)
  return <aside className="sg-capacity" aria-label="Free battle availability">
    <div role="status">
      <strong>{messages[limit.reason]}</strong>
      <p>{time && <>Check again around <time dateTime={time.toISOString()}>{time.toLocaleString(undefined, {
        month:'short', day:'numeric', hour:'numeric', minute:'2-digit', second:'2-digit', timeZoneName:'short'
      })}</time>. </>}Your draft stays here while this page is open.</p>
    </div>
    <div className="sg-capacity-actions">
      <button type="button" disabled={checking} onClick={refresh}>{checking ? 'Checking…' : 'Check availability'}</button>
      <Link to="/app/history" target="_blank" rel="noopener noreferrer">History ↗</Link>
      <a href="/home#examples" target="_blank" rel="noopener noreferrer">Try an example ↗</a>
    </div>
  </aside>
}
