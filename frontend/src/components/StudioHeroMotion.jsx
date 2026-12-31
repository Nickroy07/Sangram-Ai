import React, { useEffect, useRef, useState } from 'react'
import { attachRipples } from './heroRipples'

export function StudioHeroMotion() {
  const [enabled, setEnabled] = useState(false)
  const [playing, setPlaying] = useState(false)
  const layer = useRef(null)
  useEffect(() => {
    if (enabled && layer.current) return attachRipples(layer.current)
  }, [enabled])
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: no-preference)')
    const connection = navigator.connection
    const update = () => {
      const allowed = preference.matches && !connection?.saveData
      setEnabled(allowed)
      if (!allowed) setPlaying(false)
    }
    update()
    preference.addEventListener('change', update)
    connection?.addEventListener?.('change', update)
    return () => {
      preference.removeEventListener('change', update)
      connection?.removeEventListener?.('change', update)
    }
  }, [])

  return <div ref={layer} className="studio-hero-motion" aria-hidden="true">
    <picture className="studio-hero-motion-poster">
      <source media="(min-width: 741px)" srcSet="/media/sangram-hero-poster.webp" />
      <img src="/media/sangram-hero-poster-small.webp" alt="" width="360" height="203" />
    </picture>
    {enabled && <video className={'studio-hero-motion-video' + (playing ? ' has-played' : '')}
      muted autoPlay loop playsInline disablePictureInPicture
      onPlaying={() => setPlaying(true)} onError={() => setPlaying(false)}>
      <source src="/media/sangram-hero-motion.webm" type="video/webm" />
      <source src="/media/sangram-hero-motion.mp4" type="video/mp4" />
    </video>}
    {enabled && <><canvas className="sg-refraction" /><canvas className="sg-glitter" /></>}
  </div>
}
