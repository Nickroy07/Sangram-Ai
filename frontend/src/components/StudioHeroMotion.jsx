import React, { useEffect, useRef, useState } from 'react'

// Only request video bytes where the motion can actually be displayed.
const motionQuery = '(min-width: 741px) and (prefers-reduced-motion: no-preference)'

export function StudioHeroMotion() {
  const videoRef = useRef(null)
  const [enabled, setEnabled] = useState(false)
  const [state, setState] = useState('ready')

  useEffect(() => {
    const preference = window.matchMedia(motionQuery)
    const connection = navigator.connection
    const update = () => {
      const allowed = preference.matches && !connection?.saveData
      if (!allowed) {
        videoRef.current?.pause()
        setState('ready')
      }
      setEnabled(allowed)
    }
    update()
    preference.addEventListener('change', update)
    connection?.addEventListener?.('change', update)
    return () => {
      preference.removeEventListener('change', update)
      connection?.removeEventListener?.('change', update)
    }
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (enabled && video) video.play().catch(() => {})
  }, [enabled])

  function toggle() {
    const video = videoRef.current
    if (!video) return
    if (!video.paused) {
      video.pause()
      return
    }
    if (video.ended) video.currentTime = 0
    video.play().catch(() => {})
  }

  return <>
    <div className="studio-hero-motion" aria-hidden="true">
      <picture className="studio-hero-motion-poster">
        <source media="(min-width: 741px)" srcSet="/media/sangram-hero-poster.webp" />
        <img src="/media/sangram-hero-poster-small.webp" alt="" width="360" height="203" />
      </picture>
      {enabled && state !== 'error' && <video ref={videoRef}
        className={`studio-hero-motion-video ${state !== 'ready' ? 'has-played' : ''}`}
        muted playsInline preload="none" disablePictureInPicture
        onPlaying={() => setState('playing')}
        onPause={(e) => setState(e.currentTarget.ended ? 'ended' : 'paused')}
        onEnded={() => setState('ended')}
        onError={() => setState('error')}
      >
        <source src="/media/sangram-hero-motion.webm" type="video/webm" />
        <source src="/media/sangram-hero-motion.mp4" type="video/mp4" onError={() => setState('error')} />
      </video>}
    </div>
    {enabled && state !== 'error' && <button className="studio-motion-toggle" type="button" onClick={toggle}>
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {state === 'playing' ? <path d="M7 5v10m6-10v10"/> : <path d="m7 4 9 6-9 6z"/>}
      </svg>
      {state === 'playing' ? 'Pause motion' : state === 'paused' ? 'Resume motion' : state === 'ended' ? 'Replay motion' : 'Play motion'}
    </button>}
  </>
}
