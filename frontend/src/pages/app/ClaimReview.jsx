import React from 'react'
import { reviewPositions } from './reviewPositions'

export function ClaimReview({brief, onOpen}) {
  if (!brief.messages.length) return null
  return <details className="brief-sources" style={{maxWidth:'76ch', marginInline:'auto'}}>
    <summary style={{cursor:'pointer'}}>Trace the arguments across four rounds</summary>
    <p>These excerpts come from the debate. Repetition does not verify a claim. No independent sources have been checked.</p>
    {reviewPositions(brief).map(({source,replies,repeated,carried}) =>
      <section key={source.id} className="mt-4">
        <button type="button" className="brief-source" data-review-id={source.id} onClick={()=>onOpen(source)}>
          <strong>Round {source.round} · {source.speaker} · {source.modelName}</strong>
          <span>{source.text.slice(0,240)}{source.text.length>240?'…':''}</span>
        </button>
        {repeated && <p>Both speakers used this wording. It remains unverified.</p>}
        {carried && <p>Repeated in this speaker’s closing position.</p>}
        {!replies.length && <p className="text-muted">No linked response recorded.</p>}
        {replies.map(reply=><button key={reply.id} type="button" className="brief-source" data-review-id={reply.id} onClick={()=>onOpen(reply)}>
          <strong>Response · Round {reply.round} · {reply.speaker} · Unresolved</strong>
          <span>{reply.text.slice(0,240)}{reply.text.length>240?'…':''}</span>
        </button>)}
      </section>)}
  </details>
}
