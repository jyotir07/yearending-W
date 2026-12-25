import type { ReactNode } from 'react'
import type { Speaker } from './types.ts'

function Doctor() {
  return (
    <svg className="figure" viewBox="0 0 220 260" aria-hidden="true">
      <path d="M22 260c0-58 14-88 58-99l30 14 30-14c44 11 58 41 58 99z" fill="#fbf4e3" />
      <path d="M22 260c0-58 14-88 58-99l6 3c-30 20-38 50-38 96z" fill="#e6d8b8" />
      <path d="M82 161l28 60 28-60-28-12z" fill="#7f97c4" />
      <path d="M104 178h12l5 60-11 14-11-14z" fill="#17244a" />
      <path d="M92 128h36v36c-8 13-28 13-36 0z" fill="#8f5a3a" />
      <path d="M80 160l30 62-13 38H78L64 196z" fill="#fffaf0" />
      <path d="M140 160l-30 62 13 38h19l14-64z" fill="#fffaf0" />
      <path d="M64 196l14 64M156 196l-14 64" stroke="#d9c9a3" strokeWidth="2" fill="none" />
      <path d="M72 84c0-34 14-50 38-50s38 16 38 50c0 36-18 60-38 60S72 120 72 84z" fill="#a86c47" />
      <path d="M110 144c20 0 38-24 38-60 0-18-4-31-11-39 4 40-6 78-27 99z" fill="#935a39" />
      <path d="M68 86c-6-42 12-66 44-66 30 0 46 22 40 64-4-14-8-22-14-28-16 6-40 6-54-2-8 8-12 18-16 32z" fill="#131b33" />
      <path d="M86 80q8-5 16 0M120 80q8-5 16 0" stroke="#131b33" strokeWidth="4" strokeLinecap="round" fill="none" />
      <ellipse cx="95" cy="93" rx="3.4" ry="4.4" fill="#24130b" /><ellipse cx="127" cy="93" rx="3.4" ry="4.4" fill="#24130b" />
      <path d="M112 92l5 16h-8" stroke="#7a472b" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M100 122q11 7 22-1" stroke="#5e2f1c" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <path d="M84 158c-10 34-2 54 10 60M136 158c10 28 6 44-2 52" stroke="#2f3f73" strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle cx="133" cy="217" r="9" fill="#d8b56a" stroke="#2f3f73" strokeWidth="4" />
    </svg>
  )
}

function Dadi() {
  return (
    <svg className="figure" viewBox="0 0 220 260" aria-hidden="true">
      <path d="M42 118C30 48 66 20 112 20s84 32 74 102c16 38 26 84 26 138H8c0-54 12-104 34-142z" fill="#2c437f" />
      <path d="M150 34c32 20 42 50 36 88 16 38 26 84 26 138h-40c0-70-6-150-22-226z" fill="#21336a" />
      <path d="M78 150h52v34c-12 18-40 18-52 0z" fill="#9b6643" />
      <path d="M66 176l40 34 42-34 26 84H42z" fill="#d8b56a" />
      <path d="M66 176l40 34 42-34" stroke="#b18d42" strokeWidth="3" fill="none" />
      <path d="M64 104c0-36 16-54 42-54s44 18 44 54-22 62-43 62-43-26-43-62z" fill="#bb8159" />
      <path d="M107 166c21 0 43-26 43-62 0-16-3-28-9-37 3 44-8 78-34 99z" fill="#a56d48" />
      <path d="M60 108c-2-42 18-62 48-62s48 20 46 60c-6-24-20-38-46-42-26 4-42 20-48 44z" fill="#ece6da" />
      <path d="M108 46v18" stroke="#c9c0ae" strokeWidth="3" />
      <circle cx="106" cy="77" r="4" fill="#17244a" />
      <g stroke="#17244a" strokeWidth="3.5" fill="#fff8e7" fillOpacity=".28">
        <circle cx="87" cy="104" r="15" /><circle cx="126" cy="104" r="15" /><path d="M102 102q4-4 9 0" fill="none" />
      </g>
      <ellipse cx="88" cy="106" rx="3.2" ry="4" fill="#24130b" /><ellipse cx="125" cy="106" rx="3.2" ry="4" fill="#24130b" /><path d="M80 101q8-5 15 0M118 101q8-5 15 0" stroke="#8a5535" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M106 108l-5 16h8" stroke="#8a5535" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M93 140q13 8 27 0" stroke="#6e3a22" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <path d="M72 130q4 6 3 12M142 130q-4 6-3 12" stroke="#94603d" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M58 126C44 76 66 40 110 38s62 40 50 88c10 24 14 60 12 134h40c0-54-10-100-26-138C196 52 158 20 112 20S30 48 42 118C20 156 8 206 8 260h34c-2-62 4-104 16-134z" fill="#2c437f" />
      <path d="M58 126C44 76 66 40 110 38s62 40 50 88c10 24 14 60 12 134M42 260c-2-62 4-104 16-134" stroke="#d8b56a" strokeWidth="6" fill="none" />
    </svg>
  )
}

const PLANKS = 17
const sag = (t: number) => 6 + 30 * 4 * t * (1 - t)

function RopeBridge() {
  const xs = Array.from({ length: PLANKS }, (_, i) => (i + 0.5) / PLANKS)
  const rope = (lift: number) =>
    `M0 ${sag(0) - lift} ` + Array.from({ length: 21 }, (_, i) => `L${i * 20} ${sag(i / 20) - lift}`).join(' ')
  return (
    <svg className="rope-bridge" viewBox="0 -34 400 84" preserveAspectRatio="none" aria-hidden="true">
      <path d={rope(34)} className="rope" />
      {xs.filter((_, i) => i % 2 === 0).map((t) => <path key={t} d={`M${t * 400} ${sag(t) - 34}V${sag(t)}`} className="rope thin" />)}
      {xs.map((t, i) => (
        <rect key={t} x={t * 400 - 10} y={sag(t)} width="20" height="9" fill={i % 3 ? '#c9a566' : '#ad8848'} />
      ))}
      <path d={rope(-10)} className="rope" />
    </svg>
  )
}

export interface StageProps {
  lit: Speaker | 'both' | 'none'
  speaking?: Speaker | null
  middle?: ReactNode
  under?: Partial<Record<Speaker | 'gap', ReactNode>>
  className?: string
}

const SIDES = [['doctor', 'The doctor', Doctor], ['dadi', 'Dadi', Dadi]] as const

export function Stage({ lit, speaking, middle, under, className = '' }: StageProps) {
  return (
    <div className={`stage ${className}`}>
      {SIDES.map(([who, name, Figure]) => (
        <div key={who} className={`side ${who} ${lit === who || lit === 'both' ? 'lit' : ''} ${speaking === who ? 'speaking' : ''}`}>
          <div className="beam" aria-hidden="true" />
          <Figure />
          <p className="name">{name}</p>
        </div>
      ))}
      <div className="middle">{middle}<RopeBridge /></div>
      {(['doctor', 'gap', 'dadi'] as const).map((where) => (
        <div key={where} className={`under ${where}`}>{under?.[where]}</div>
      ))}
    </div>
  )
}

export function PaperFilter() {
  return (
    <svg width="0" height="0" className="defs" aria-hidden="true">
      <filter id="deckle" x="-3%" y="-6%" width="106%" height="112%">
        <feTurbulence type="fractalNoise" baseFrequency=".035 .05" numOctaves="3" seed="7" />
        <feDisplacementMap in="SourceGraphic" scale="5" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  )
}
