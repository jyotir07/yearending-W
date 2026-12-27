import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrivedIcon, ChangedIcon, FellIcon, UnclearIcon } from './Icons.tsx'
import { NAME_MID, plural } from './names.ts'
import { resultSentence } from './pattern.ts'
import { Stage } from './Stage.tsx'
import type { JudgedUnit, Judgement, Speaker, Status } from './types.ts'

const TAG: Record<Status, { Icon: () => React.JSX.Element; text: string }> = {
  intact: { Icon: ArrivedIcon, text: 'Arrived' },
  changed: { Icon: ChangedIcon, text: 'Arrived different from this' },
  missing: { Icon: FellIcon, text: 'Fell' },
  unclear: { Icon: UnclearIcon, text: 'Couldn’t tell, not counted' },
}

const STAGGER = 650
const CROSSING = 1700
const LEAN = [-1.6, 1.1, -0.7, 1.8, -1.2, 0.8]

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function Slip({ unit, order }: { unit: JudgedUnit; order: number }) {
  const { Icon, text } = TAG[unit.status]
  return (
    <li
      className={`slip ${unit.status}`}
      data-unit={unit.id}
      style={{ '--lean': `${LEAN[order % LEAN.length]}deg`, '--land': `${order * STAGGER + CROSSING}ms` } as CSSProperties}
    >
      <span className="slip-text">
        <span className="slip-label">{unit.label}</span>
      </span>
      <span className="slip-tag"><Icon />{text}</span>
    </li>
  )
}

function crossing(status: Status, from: string, mid: string): Keyframe[] {
  const start = { transform: `${from} scale(.5)`, opacity: 0, offset: 0 }
  const lift = { transform: `${from} scale(1)`, opacity: 1, offset: 0.16, easing: 'cubic-bezier(.4,0,.3,1)' }
  if (status === 'missing') {
    return [
      start, lift,
      { transform: `${mid} rotate(0deg)`, offset: 0.52 },
      { transform: `${mid} rotate(-9deg)`, offset: 0.62 },
      { transform: `${mid} rotate(7deg)`, offset: 0.7, easing: 'cubic-bezier(.6,0,.9,.5)' },
      { transform: 'translate(0,0) rotate(calc(var(--lean) * 3))', offset: 1 },
    ]
  }
  if (status === 'changed') {
    return [
      start, lift,
      { transform: `${mid} rotate(0deg)`, offset: 0.5 },
      { transform: `${mid} rotateX(180deg)`, offset: 0.64 },
      { transform: `${mid} rotateX(360deg)`, offset: 0.76 },
      { transform: 'translate(0,0) rotate(var(--lean))', offset: 1 },
    ]
  }
  return [start, lift, { transform: mid, offset: 0.58 }, { transform: 'translate(0,0) rotate(var(--lean))', offset: 1 }]
}

interface Props {
  judgement: Judgement
  speaker: Speaker
  listener: Speaker
  /** Shown under the verdict once every slip has landed. */
  action: ReactNode
  onSettled: () => void
}

export function Bridge({ judgement: { units }, speaker, listener, action, onSettled }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [settled, setSettled] = useState(false)
  const notify = useRef(onSettled)
  notify.current = onSettled

  useLayoutEffect(() => {
    const el = root.current!
    if (reducedMotion()) return setSettled(true)
    const centre = (e: Element) => {
      const r = e.getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }
    const from = centre(el.querySelector(`.side.${speaker} .figure`)!)
    const deck = centre(el.querySelector('.rope-bridge')!)
    const runs = units.map((u, i) => {
      const slip = el.querySelector<HTMLElement>(`[data-unit="${CSS.escape(u.id)}"]`)!
      const to = centre(slip)
      const move = (p: { x: number; y: number }, up = 0) => `translate(${p.x - to.x}px, ${p.y - to.y - up}px)`
      return slip.animate(crossing(u.status, move(from), move(deck, 26)), {
        duration: CROSSING, delay: i * STAGGER, fill: 'backwards', easing: 'linear',
      })
    })
    let live = true
    void Promise.allSettled(runs.map((r) => r.finished)).then(() => live && setSettled(true))
    return () => {
      live = false
      runs.forEach((r) => r.cancel())
    }
  }, [units, speaker])

  useEffect(() => {
    if (!settled) return
    notify.current()
    const el = root.current!
    const next = el.querySelector('.verdict .primary')
    // On a phone what fell lands below the screen. Move down to show it, unless they already have.
    if (window.scrollY > 0 || !next || next.getBoundingClientRect().bottom < window.innerHeight) return
    const headline = el.querySelector('.verdict h1')!
    const top = headline.getBoundingClientRect().top + parseFloat(getComputedStyle(headline).paddingTop) - 4
    window.scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [settled])

  const skip = () => root.current!.getAnimations({ subtree: true }).forEach((a) => {
    if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish()
  })

  const slips = (label: string, ...statuses: Status[]) => {
    const shown = units.map((unit, order) => ({ unit, order })).filter(({ unit }) => statuses.includes(unit.status))
    return shown.length > 0 && (
      <ul className="slips" aria-label={label}>{shown.map((s) => <Slip key={s.unit.id} {...s} />)}</ul>
    )
  }

  const to = NAME_MID[listener]
  const arrived = slips(`Reached ${to}`, 'intact', 'changed')
  const fell = slips('Fell in the gap', 'missing')

  return (
    <div ref={root} className={`crossing from-${speaker} ${settled ? 'settled' : ''}`}>
      <Stage
        lit="both"
        middle={slips('Waiting midway', 'unclear')}
        under={{
          [speaker]: (
            <div className="verdict">
              <h1 tabIndex={-1} data-focus>
                {settled ? resultSentence({ units }) : `Carrying ${plural(units.length, 'fact')} to ${to}.`}
              </h1>
              {settled ? action : <button className="quiet" onClick={skip}>Show it all now</button>}
            </div>
          ),
          gap: <><p className="zone">Lost in the gap</p>{fell || <p className="nothing">{settled ? 'Nothing fell.' : ''}</p>}</>,
          [listener]: <><p className="zone">Reached {to}</p>{arrived || <p className="nothing">{settled ? 'Nothing we could be sure of.' : ''}</p>}</>,
        }}
      />
    </div>
  )
}
