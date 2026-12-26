import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { api, messageOf } from './api.ts'
import { canRecord, MAX_SECONDS, METER_BARS, useRecorder } from './audio.ts'
import { KeysIcon, MicIcon, StopIcon } from './Icons.tsx'
import { langName, listenerOf, NAME_MID } from './names.ts'
import { Problem, Tip, Waiting } from './Parts.tsx'
import type { Category, TurnInfo } from './types.ts'

const MAX_CHARS = 1000 // The server's limit.

type Step =
  | { at: 'voice' }
  | { at: 'type' }
  | { at: 'writing'; audio: Blob }
  | { at: 'failed'; audio: Blob; message: string }
  | { at: 'confirm' }

interface Props {
  sceneId: string
  lang: string
  turn: TurnInfo
  /** Set when the user is correcting a transcript that was already judged. */
  correcting?: string
  /** On a retry, the kind of fact the last try lost most. */
  tip: Category | null
  /** The button that plays the speaker again. Left out while recording, so it can't be recorded. */
  replay: ReactNode
  onVoice: () => void
  onSend: (transcript: string) => void
}

export function Answer({ sceneId, lang, turn, correcting, tip, replay, onVoice, onSend }: Props) {
  const [step, setStep] = useState<Step>(() => ({ at: correcting !== undefined ? 'confirm' : canRecord() ? 'voice' : 'type' }))
  const [text, setText] = useState(correcting ?? '')
  const [empty, setEmpty] = useState(false)
  const alive = useRef(true)
  const box = useRef<HTMLTextAreaElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const id = useId()

  const write = async (audio: Blob) => {
    setStep({ at: 'writing', audio })
    try {
      const transcript = await api.transcribe(audio, sceneId, turn.id, lang)
      if (!alive.current) return
      setText(transcript)
      setStep({ at: 'confirm' })
    } catch (e) {
      if (alive.current) setStep({ at: 'failed', audio, message: messageOf(e) })
    }
  }
  const recorder = useRecorder(write)

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  useEffect(() => {
    if (step.at === 'type') box.current?.focus()
    else heading.current?.focus()
  }, [step.at])

  const to = NAME_MID[listenerOf(turn)]
  const language = langName(turn.answer_lang)
  const say = `Now tell ${to}, in ${language}.`
  const toVoice = () => { setText(''); setEmpty(false); setStep({ at: 'voice' }) }
  const toType = () => { recorder.cancel(); setStep({ at: 'type' }) }

  if (step.at === 'writing') return <Waiting>Writing down what you said…</Waiting>
  if (step.at === 'failed') {
    return (
      <Problem
        title="We couldn’t write that down."
        message={step.message}
        actions={[['Send the same recording again', () => write(step.audio)], ['Record again', toVoice], ['Type it instead', toType]]}
      />
    )
  }

  if (step.at === 'voice') {
    const { state, seconds, levels, error } = recorder
    if (error?.noMic) {
      return (
        <Problem
          title="No microphone."
          message={`${error.message} You can type what you would say instead.`}
          actions={[['Type it instead', toType], ['Try the microphone again', recorder.start]]}
        />
      )
    }
    const recording = state === 'recording'
    return (
      <section className="answer">
        <h1 ref={heading} tabIndex={-1}>{say}</h1>
        {error ? <p className="hint strong" role="alert">{error.message}</p>
          : <p className="hint">Say it aloud, as if {turn.speaker === 'dadi' ? 'the doctor' : 'Dadi'} were in front of you. You have {MAX_SECONDS} seconds.</p>}
        {tip && <Tip category={tip} />}
        {recording && (
          <div className="meter">
            <div className="bars" aria-hidden="true">
              {Array.from({ length: METER_BARS }, (_, i) => {
                const level = levels[i - METER_BARS + levels.length] ?? 0
                return <i key={i} style={{ transform: `scaleY(${Math.max(0.06, Math.min(1, Math.sqrt(level) * 1.3))})` }} />
              })}
            </div>
            <p role="timer" aria-live="off">{seconds} of {MAX_SECONDS} seconds</p>
          </div>
        )}
        <div className="row">
          {recording
            ? <button className="primary big recording" onClick={recorder.stop}><StopIcon />Stop, I’m done</button>
            : <button className="primary big" disabled={state === 'asking'} onClick={() => { onVoice(); void recorder.start() }}>
                <MicIcon />{state === 'asking' ? 'Waiting for the microphone…' : 'Start speaking'}
              </button>}
          {!recording && <button className="secondary" onClick={toType}><KeysIcon />Type instead</button>}
          {state === 'idle' && replay}
        </div>
        <p className="sr-only" role="status">{recording ? 'Recording. Press the button again to stop.' : ''}</p>
      </section>
    )
  }

  const confirming = step.at === 'confirm'
  return (
    <form
      className="answer"
      onSubmit={(e) => {
        e.preventDefault()
        const said = text.trim()
        if (said) return onSend(said)
        setEmpty(true)
        box.current?.focus()
      }}
    >
      <h1 ref={heading} tabIndex={-1}>{confirming ? 'Is this what you said?' : say}</h1>
      <p className="hint" id={`${id}-hint`}>
        {confirming
          ? 'Speech recognition mishears words. Fix anything it got wrong before we check it.'
          : `Write it the way you would say it aloud.${turn.answer_lang === 'en-IN' ? '' : ` ${language} script or English letters both work.`}`}
      </p>
      {tip && !confirming && <Tip category={tip} />}
      <div className="paper sheet">
        <label className="sr-only" htmlFor={id}>What you said</label>
        <textarea
          ref={box}
          id={id}
          value={text}
          rows={4}
          maxLength={MAX_CHARS}
          aria-describedby={`${id}-hint`}
          aria-invalid={empty}
          onChange={(e) => { setText(e.target.value); setEmpty(false) }}
        />
      </div>
      {empty && <p className="hint strong" role="alert">Write what you would say to {to} first.</p>}
      <div className="row">
        <button className="primary big">{confirming ? 'Yes, send it across' : 'Send it across'}</button>
        {canRecord() && <button type="button" className="secondary" onClick={toVoice}><MicIcon />{confirming ? 'Record again' : 'Speak instead'}</button>}
        {!confirming && replay}
      </div>
    </form>
  )
}
