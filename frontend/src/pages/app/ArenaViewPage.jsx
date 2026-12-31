import React, { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { battlesApi, savedApi, subscribeBattle } from '../../services/api'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import { Button } from '../../components/common/Button'
import { StudioIcon } from '../../components/ArenaStudio'
import { BattleComparison } from '../../components/Comparison'

export const ArenaViewPage = () => {
  const { id } = useParams()
  return <BattleReplay key={id} id={id} />
}

function BattleReplay({ id }) {
  const { authConfig } = useAuth()
  const [attempt, setAttempt] = useState(0)
  const { showToast } = useToast()
  const [battle, setBattle] = useState(null)
  const [error, setError] = useState('')
  const [liveRound, setLiveRound] = useState(1)
  const [selectedRound, setSelectedRound] = useState(null)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    setError('')
    setBattle(null)
    setLiveRound(1)
    // A retry keeps the reviewer's choice. Changing IDs remounts BattleReplay.
    let closeStream = () => {}
    const stop = () => {
      if (!active) return
      active = false
      closeStream()
    }
    const fail = (err) => {
      if (!active) return
      setError(err?.message || 'The battle failed.')
      stop()
    }
    const load = async () => {
      try {
        const initial = await battlesApi.get(id)
        if (!active) return
        if (initial.status === 'failed') {
          fail({ message: initial.finalAnswer })
          return
        }
        if (initial.status === 'completed') {
          if (!initial.finalAnswer?.trim()) {
            fail({ message: 'No recommendation was recorded. Reload this battle to check again.' })
            return
          }
          setBattle(initial)
          return
        }

        // A new subscription replays the persisted messages from the beginning.
        setBattle({ ...initial, messages: [], roundSummaries: [] })
        let stage = { round: 1, stageKey: '' }
        let finalReceived = false
        const started = new Set()
        const finished = new Set()
        let recovering = false
        function recover(error) {
          if (!active || recovering) return
          recovering = true
          closeStream()
          // A missing final frame or transport disconnect can follow a successful commit.
          // Fetch the stored result once. Never start a second battle here.
          battlesApi.get(id).then(result => {
            if (!active) return
            if (result.status !== 'completed' || !result.finalAnswer?.trim()) {
              fail(result.status === 'failed' ? { message: result.finalAnswer } : error)
              return
            }
            setBattle(result)
            stop()
          }).catch(fail)
        }
        closeStream = subscribeBattle(id, (type, data) => {
          if (!active || recovering) return
          if (type === 'battle.stage') {
            stage = data
            setLiveRound(data.round)
            return
          }
          if (type === 'battle.message.start') {
            // A burst can advance several stages before React applies this update.
            const { round, stageKey } = stage
            if (started.has(data.messageId)) return
            started.add(data.messageId)
            const fighter = initial.fighters.find((item) => item.modelId === data.modelId)
            setBattle((value) => ({ ...value, messages: [...value.messages, {
              id: data.messageId, round, stageKey, stageLabel: data.stageLabel,
              speaker: data.speaker, modelId: data.modelId, modelName: fighter?.name || data.modelId,
              provider: fighter?.provider || '', modelLabel: fighter?.modelLabel || '', text: '', challenges: null,
            }] }))
            return
          }
          if (type === 'battle.message.chunk' || type === 'battle.message.done') {
            if (!started.has(data.messageId) || finished.has(data.messageId)) return
          }
          if (type === 'battle.message.chunk') {
            setBattle((value) => ({ ...value, messages: value.messages.map((message) => message.id === data.messageId ? { ...message, text: message.text + data.delta } : message) }))
            return
          }
          if (type === 'battle.message.done') {
            finished.add(data.messageId)
            setBattle((value) => ({ ...value, messages: value.messages.map((message) => message.id === data.messageId ? { ...message, challenges: data.challenges, contention: data.contention, converging: data.converging } : message) }))
            return
          }
          if (type === 'battle.round.summary') { setBattle((value) => ({ ...value, roundSummaries: [...value.roundSummaries, data.summary] })); return }
          if (type === 'battle.final') {
            finalReceived = Boolean(data.finalAnswer?.trim())
            setBattle((value) => ({ ...value, finalAnswer: data.finalAnswer, insights: data.insights, agreement: data.agreement })); return }
          if (type === 'battle.error') { fail(data); return }
          if (type === 'battle.done') {
            if (!finalReceived) {
              recover({ message: 'The recommendation hasn’t arrived. Reload this battle to check again.' })
              return
            }
            setBattle((value) => ({ ...value, status: 'completed' }))
            stop()
          }
        }, recover)
        if (!active || recovering) closeStream()
      } catch (err) { fail(err) }
    }
    load()
    return stop
  }, [id, attempt])

  const saveToLibrary = async () => {
    if (saving || !battle?.finalAnswer) return
    try {
      setSaving(true)
      await savedApi.save({
        battleId: battle.id, question: battle.question, finalAnswer: battle.finalAnswer,
        fighters: battle.fighters.map((fighter) => fighter.modelId)
      })
      setSaved(true)
      showToast('Saved to your account.', 'success')
    } catch (err) { showToast(err.message, 'error') } finally { setSaving(false) }
  }

  if (error) return <div className="arena-loading-screen py-16 text-center">
    <p className="auth-alert error-alert" role="alert">{error}</p>
    <button type="button" className="studio-primary" onClick={() => setAttempt(n => n + 1)}>Reload this battle</button>
    <Link to="/app/history" className="studio-secondary">History</Link>
  </div>
  if (!battle) return <div className="arena-loading-screen py-16 text-center" role="status"><div className="btn-spinner mx-auto mb-4" /><p className="text-muted">Connecting to the debate…</p></div>

  const running = battle.status !== 'completed'
  const round = selectedRound ?? liveRound
  const visibleMessages = battle.messages.filter((message) => message.round === round)
  const copyAnswer = async () => {
    try {
      await navigator.clipboard.writeText(battle.finalAnswer)
      showToast('Synthesis copied.', 'success')
    } catch {
      showToast('Could not copy the synthesis.', 'error')
    }
  }

  return <div className="war-room-view studio-battle">
    <div className="war-room-header-bar">
      <div className="header-bar-left">
        <div className="status-indicator-pill" role="status" data-running={running}>
          <span className="live-dot" aria-hidden="true" /><span>{running ? 'In progress' : 'Complete'}</span>
        </div>
        <h1 className="war-room-heading">{battle.question}</h1>
      </div>
      <Link to="/app/arena" className="studio-secondary"><StudioIcon name="plus" size={16} />New debate</Link>
    </div>
    {!running && <section className="synthesis-column mt-6" style={{maxWidth: "76ch", marginInline: "auto"}} aria-labelledby="studio-synthesis-title">
        <div className="synthesis-verdict-card">
          <div className="verdict-card-top"><span className="verdict-tag">{`Sangram AI · Edited by ${battle.fighters[0]?.name || 'the first participant'}`}</span></div>
          <h2 className="verdict-card-title" id="studio-synthesis-title">Recommendation</h2>
          <div className="verdict-text-box"><p>{battle.finalAnswer || 'No recommendation was returned.'}</p></div>
          {battle.agreement?.score != null && <p className="text-muted">Agreement score: {battle.agreement.score}{battle.agreement.note ? ` · ${battle.agreement.note}` : ''}</p>}
          <div className="verdict-actions-row">
            {authConfig.free_battles ? <Link to="/app/history" className="studio-secondary">View history</Link> :
              <Button variant="primary" className="w-full" onClick={saveToLibrary} loading={saving} disabled={saved || running || !battle.finalAnswer}>{saved ? 'Saved' : 'Save answer'}</Button>}
            <Button variant="outline" className="w-full mt-2" onClick={copyAnswer} disabled={!battle.finalAnswer}>Copy recommendation</Button>
          </div>
        </div>
      </section>}
    {!running && <BattleComparison battle={battle} />}
    <details key={running ? 'progress' : 'review'} open={running || selectedRound !== null} className="mt-6">
      <summary style={{cursor: 'pointer', paddingBlock: '1rem'}}>{running ? 'Debate in progress' : 'Review the arguments and challenges'}</summary>
    <div className="studio-round-toolbar">
      <nav className="stage-nav-pillbox" aria-label="Debate rounds">
        {['Opening', 'Counterarguments', 'Rebuttals', 'Final positions'].map((label, index) => (
          <button key={label} type="button" aria-pressed={round === index + 1} data-live={running && liveRound === index + 1} className={`stage-step-btn ${round === index + 1 ? 'active' : ''}`} onClick={() => setSelectedRound(index + 1)}>
            {index + 1}. {label}
          </button>
        ))}
      </nav>
      {running && <div className="studio-live-controls">
        <span role="status">Live: round {liveRound}</span>
        <button type="button" className="studio-follow-live" aria-pressed={selectedRound === null} onClick={() => setSelectedRound(null)}>
          <span aria-hidden="true" /> Follow live
        </button>
      </div>}
    </div>
      <section className="debate-stream-column" aria-labelledby="studio-round-title">
        <div className="column-title-bar"><h2 id="studio-round-title" className="column-title">Round {round} · {visibleMessages.length} {visibleMessages.length === 1 ? 'response' : 'responses'}</h2></div>
        <div className="debate-rounds-stack">
          {!visibleMessages.length && <p className="studio-catalog-note">{running ? (round > liveRound ? 'This round hasn’t started yet.' : 'No responses yet for this round.') : 'No responses were recorded for this round.'}</p>}
          {visibleMessages.map((message) => <article key={message.id} data-message-id={message.id} data-speaker={message.speaker} className="debate-round-box">
            <div className="round-box-header"><div className="speaker-identity">
              <span className="speaker-name">{message.speaker} · {message.modelName}</span>
              <span className="speaker-role-tag">{[message.provider, message.stageLabel].filter(Boolean).join(' · ')}</span>
            </div></div>
            <p className="round-speech-text">{message.text || 'Waiting for response…'}</p>
            {message.challenges && <p className="text-muted">Responding to: {message.challenges}</p>}
          </article>)}
        </div>
      </section>
    </details>
  </div>
}
