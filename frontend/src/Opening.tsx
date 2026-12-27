import { useEffect, useRef, useState } from 'react'
import { reducedMotion } from './Bridge.tsx'
import { Stage } from './Stage.tsx'

// When each beat starts, in ms: the doctor speaks, "not" falls, Dadi hears, the last line.
const BEATS = [300, 2300, 3700, 5400]

export function Opening({ onDone }: { onDone: () => void }) {
  const [beat, setBeat] = useState(() => (reducedMotion() ? BEATS.length : 0))
  const root = useRef<HTMLDivElement>(null)
  const word = useRef<HTMLElement>(null)
  const over = beat >= BEATS.length

  useEffect(() => {
    if (reducedMotion()) return
    const timers = BEATS.map((ms, i) => setTimeout(() => setBeat((b) => Math.max(b, i + 1)), ms))
    return () => timers.forEach(clearTimeout)
  }, [])

  // The fall is measured, so the word lands in the gap at any width.
  useEffect(() => {
    if (beat < 2) return
    const place = () => {
      const from = word.current!.parentElement!.getBoundingClientRect()
      const gap = root.current!.querySelector('.under.gap')!.getBoundingClientRect()
      word.current!.style.setProperty('--dx', `${gap.x + gap.width / 2 - from.x - from.width / 2}px`)
      word.current!.style.setProperty('--dy', `${gap.y + gap.height * 0.68 - from.y - from.height / 2}px`)
    }
    place()
    void document.fonts.ready.then(() => word.current && place())
    addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [beat >= 2])

  return (
    <div ref={root} className={`opening beat-${beat}`}>
      <h1 className="sr-only">Dubhashi: practise interpreting for someone you love</h1>
      <div className="lines">
        <p className="line said">
          <span className="who">The doctor said:</span>
          <span className="words">Do <span className="hole"><em ref={word} className={beat >= 2 ? 'fallen' : ''}>not</em></span> take two.</span>
        </p>
        <p className="line heard">
          <span className="who">Dadi heard:</span>
          <span className="words" lang="hi-IN">दो ले लेना।</span>
          <span className="meaning">Take two.</span>
        </p>
      </div>
      <Stage lit={beat >= 3 ? 'both' : beat >= 1 ? 'doctor' : 'none'} />
      <div className="closing">
        <p className="you">You were the interpreter.</p>
        <p className="what">Dadi and her doctor share no language, so you carry every word. Practise it here, and see what you lose on the way.</p>
      </div>
      <button className={over ? 'primary' : 'quiet'} onClick={onDone}>{over ? 'Start practising' : 'Skip the opening'}</button>
    </div>
  )
}
