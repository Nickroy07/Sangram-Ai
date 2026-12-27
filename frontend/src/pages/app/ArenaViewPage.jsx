import { useArenaLanguage } from './ArenaLanguage'
import { PrivateMemo } from './PrivateMemo'
import { ScenarioDraft } from './ScenarioDraft'
import { ClaimReview } from './ClaimReview'
import { decisionBrief } from './decisionBrief'
import { BriefSources } from './BriefSources'
import './brief.css'
import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { battlesApi, savedApi, subscribeBattle } from '../../services/api'
import { useToast } from '../../context/ToastContext'
import { Button } from '../../components/common/Button'
import { StudioIcon } from '../../components/ArenaStudio'

export const ArenaViewPage = () => {
  const { id } = useParams()
  return <BattleReplay key={id} id={id} />
}

function BattleReplay({ id }) {
  const {hi,tr,control,lang}=useArenaLanguage()
  const navigate = useNavigate()
  const [changing, setChanging] = useState(false)
  const [retryable, setRetryable] = useState(false)
  const pending = useRef(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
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
    setRetryable(false)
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
          setRetryable(true)
          fail({ message: initial.finalAnswer })
          return
        }
        if (initial.status === 'completed') {
          setBattle(initial)
          return
        }

        // A new subscription replays the persisted messages from the beginning.
        setBattle({ ...initial, messages: [], roundSummaries: [] })
        let stage = { round: 1, stageKey: '' }
        const started = new Set()
        const finished = new Set()
        closeStream = subscribeBattle(id, (type, data) => {
          if (!active) return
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
          if (type === 'battle.final') { setBattle((value) => ({ ...value, finalAnswer: data.finalAnswer, insights: data.insights, agreement: data.agreement })); return }
          if (type === 'battle.error') { fail(data); return }
          if (type === 'battle.done') {
            setBattle((value) => ({ ...value, status: 'completed' }))
            stop()
          }
        }, fail)
        if (!active) closeStream()
      } catch (err) { fail(err) }
    }
    load()
    return stop
  }, [id, attempt])

  const changeRun = async retry => {
    if (pending.current) return
    const prompt = retry ? tr('Start a new attempt? It uses a new slot if accepted.','क्या नया प्रयास शुरू करें? स्वीकृत होने पर एक और जगह इस्तेमाल होगी।') :
      tr('Stop this debate? The current free slot will remain used.','क्या बहस रोकें? इस्तेमाल की गई जगह वापस नहीं मिलेगी।')
    if (!window.confirm(prompt)) return
    pending.current = true
    setChanging(true)
    try {
      const result = await (retry ? battlesApi.retry(id) : battlesApi.cancel(id))
      if (!mounted.current) return
      if (retry && result?.battleId) navigate('/app/arena/' + encodeURIComponent(result.battleId))
      else setAttempt(n => n + 1)
    } catch (err) {
      if (mounted.current) showToast(err.status === 429 ? tr('Your free allowance is still in use.','आपका मुफ़्त कोटा अभी इस्तेमाल में है।') :
        tr('Action could not be confirmed. Check history before trying again.','कार्रवाई की पुष्टि नहीं हो सकी। दोबारा कोशिश करने से पहले इतिहास जाँचें।'), 'error')
    } finally {
      pending.current = false
      if (mounted.current) setChanging(false)
    }
  }

  const saveToLibrary = async () => {
    if (saving || !battle?.finalAnswer) return
    try {
      setSaving(true)
      await savedApi.save({
        battleId: battle.id, question: battle.question, finalAnswer: battle.finalAnswer,
        fighters: battle.fighters.map((fighter) => fighter.modelId)
      })
      setSaved(true)
      showToast(tr('Saved to your account.','आपके खाते में सहेज दिया गया।'), 'success')
    } catch (err) { showToast(err.message, 'error') } finally { setSaving(false) }
  }

  if (error) return <div className="arena-loading-screen py-16 text-center">
    <p className="auth-alert error-alert" role="alert">{error}</p>
    <p className="text-muted">{tr('Reloading checks this debate again. It uses no new battle slot.','दोबारा लोड करने पर यही बहस खुलेगी। नई जगह इस्तेमाल नहीं होगी।')}</p>
    <button type="button" className="studio-primary" onClick={() => setAttempt(n => n + 1)}>{tr('Reload this battle','फिर से लोड करें')}</button>
    {retryable && <button type="button" className="studio-secondary" disabled={changing} onClick={() => changeRun(true)}>{tr('Start a new attempt','नया प्रयास शुरू करें')}</button>}
    <Link to="/app/history" className="studio-secondary">{tr('History','इतिहास')}</Link>
  </div>
  if (!battle) return <div className="arena-loading-screen py-16 text-center" role="status"><div className="btn-spinner mx-auto mb-4" /><p className="text-muted">{tr('Connecting to the debate…','बहस से जुड़ रहे हैं…')}</p></div>

  const brief = decisionBrief(battle)
  const openSource = message => {
    setSelectedRound(message.round)
    requestAnimationFrame(() => {
      if (!mounted.current) return
      const details = document.querySelector('.studio-battle details')
      if (details) details.open = true
      const card = Array.from(document.querySelectorAll('.debate-round-box'))
        .find(el => el.dataset.messageId === message.id && el.dataset.speaker === message.speaker)
      card?.focus({preventScroll:true})
      card?.scrollIntoView({block:'center'})
    })
  }
  const running = battle.status !== 'completed'
  const round = selectedRound ?? liveRound
  const visibleMessages = battle.messages.filter((message) => message.round === round)
  const copyAnswer = async () => {
    try {
      await navigator.clipboard.writeText(brief.answer)
      showToast(tr('Synthesis copied.','निष्कर्ष कॉपी हो गया।'), 'success')
    } catch {
      showToast(tr('Could not copy the synthesis.','निष्कर्ष कॉपी नहीं हो सका।'), 'error')
    }
  }

  return <div lang={lang} className="war-room-view studio-battle">
    <div className="war-room-header-bar">
      <div className="header-bar-left">
        <div className="status-indicator-pill" role="status" data-running={running}>
          <span className="live-dot" aria-hidden="true" /><span>{running ? tr('In progress','बहस जारी है') : tr('Complete','पूरी हुई')}</span>
        </div>
        {control}
        <h1 dir="auto" className="war-room-heading">{battle.question}</h1>
      </div>
      {running && <button type="button" className="studio-secondary" disabled={changing} onClick={() => changeRun(false)}>{tr('Cancel debate','बहस रोकें')}</button>}
      <Link to="/app/arena" className="studio-secondary"><StudioIcon name="plus" size={16} />{tr('New debate','नई बहस')}</Link>
    </div>
    {!running && <section className="synthesis-column mt-6" style={{maxWidth: "76ch", marginInline: "auto"}} aria-labelledby="studio-synthesis-title">
        <div className="synthesis-verdict-card">
          <div className="verdict-card-top"><span className="verdict-tag">{`Sangram AI · Edited by ${battle.fighters[0]?.name || 'the first participant'}`}</span></div>
          <h2 className="verdict-card-title" id="studio-synthesis-title">{tr('Recommendation','सुझाव')}</h2>
          <div className="verdict-text-box"><p>{brief.answer}</p></div>

          <div className="verdict-actions-row">
            <Button variant="primary" className="w-full" onClick={saveToLibrary} loading={saving} disabled={saved || running || !battle.finalAnswer}>{saved ? tr('Saved','सहेजा गया') : tr('Save answer','जवाब सहेजें')}</Button>
            <Button variant="outline" className="w-full mt-2" onClick={copyAnswer} disabled={!battle.finalAnswer}>{tr('Copy recommendation','सुझाव कॉपी करें')}</Button>
          </div>
        </div>
      </section>}
    {!running && <div style={{maxWidth:'76ch',marginInline:'auto'}}><BriefSources brief={brief} onOpen={openSource} /></div>}
    <details key={running ? 'progress' : 'review'} open={running || selectedRound !== null} className="mt-6">
      <summary style={{cursor: 'pointer', paddingBlock: '1rem'}}>{running ? tr('Debate in progress','बहस जारी है') : tr('Review the arguments and challenges','तर्क और प्रतितर्क देखें')}</summary>
    <div className="studio-round-toolbar">
      <nav className="stage-nav-pillbox" aria-label={tr('Debate rounds','बहस के दौर')}>
        {(hi?['शुरुआत','प्रतितर्क','खंडन','अंतिम राय']:['Opening', 'Counterarguments', 'Rebuttals', 'Final positions']).map((label, index) => (
          <button key={label} type="button" aria-pressed={round === index + 1} data-live={running && liveRound === index + 1} className={`stage-step-btn ${round === index + 1 ? 'active' : ''}`} onClick={() => setSelectedRound(index + 1)}>
            {index + 1}. {label}
          </button>
        ))}
      </nav>
      {running && <div className="studio-live-controls">
        <span role="status">Live: round {liveRound}</span>
        <button type="button" className="studio-follow-live" aria-pressed={selectedRound === null} onClick={() => setSelectedRound(null)}>
          <span aria-hidden="true" /> {tr('Follow live','लाइव देखें')}
        </button>
      </div>}
    </div>
      <section className="debate-stream-column" aria-labelledby="studio-round-title">
        <div className="column-title-bar"><h2 id="studio-round-title" className="column-title" aria-live="polite">{tr('Round','दौर')} {round} · {visibleMessages.length} {hi?'जवाब':visibleMessages.length === 1 ? 'response' : 'responses'}</h2></div>
        <div className="debate-rounds-stack">
          {!visibleMessages.length && <p className="studio-catalog-note">{running ? (round > liveRound ? 'This round hasn’t started yet.' : 'No responses yet for this round.') : 'No responses were recorded for this round.'}</p>}
          {visibleMessages.map((message) => <article tabIndex={-1} key={message.id} data-message-id={message.id} data-speaker={message.speaker} className="debate-round-box">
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
    {!running && <PrivateMemo question={battle.question} brief={brief} />}
    {!running && <ScenarioDraft question={battle.question} original={brief.answer} />}
    {!running && <ClaimReview brief={brief} onOpen={openSource} />}
  </div>
}
