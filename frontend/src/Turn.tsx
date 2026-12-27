import { useEffect, useRef, useState } from 'react'
import { Answer } from './Answer.tsx'
import { api, codeOf, messageOf } from './api.ts'
import { useClip } from './audio.ts'
import { Bridge, reducedMotion } from './Bridge.tsx'
import type { Loaded } from './hooks.ts'
import { useStepFocus } from './hooks.ts'
import { PlayIcon, StopIcon } from './Icons.tsx'
import { langName, listenerOf, NAME, NAME_MID, plural } from './names.ts'
import { Problem, Tip, Waiting } from './Parts.tsx'
import { mostLost } from './pattern.ts'
import { ReplyCard } from './Replies.tsx'
import { Stage } from './Stage.tsx'
import type { Attempt, Judgement, Language, TurnInfo } from './types.ts'

type Phase =
  | { at: 'answer'; correcting?: { transcript?: string; replaces: boolean } }
  | { at: 'judging' }
  | { at: 'failed'; transcript: string; message: string; code?: string; replaces: boolean }
  | { at: 'result' }

interface Props {
  sceneId: string
  language: Language
  turn: TurnInfo
  next: TurnInfo | undefined
  onTries: (judged: Judgement[]) => void
  onNext: () => void
}

export function Turn({ sceneId, language, turn, next, onTries, onNext }: Props) {
  const [phase, setPhase] = useState<Phase>({ at: 'answer' })
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [heard, setHeard] = useState(false)
  const [script, setScript] = useState<Loaded<string> | null>(null)
  const alive = useRef(true)
  const clip = useClip(() => api.turnAudio(sceneId, turn.id, language.code))
  const { preload } = clip
  const root = useStepFocus<HTMLDivElement>(phase.at)

  useEffect(() => {
    alive.current = true
    // A failed preload is not shown: pressing play fetches again and reports it.
    preload().catch(() => {})
    return () => { alive.current = false }
  }, [preload])
  useEffect(() => { if (clip.state === 'ended') setHeard(true) }, [clip.state])

  const askReply = (transcript: string) => {
    const reply = api.reply(sceneId, turn.id, language.code, transcript)
    reply.catch(() => {}) // ReplyCard reports it.
    return reply
  }

  const send = async (transcript: string, replaces: boolean) => {
    clip.stop()
    setPhase({ at: 'judging' })
    const reply = askReply(transcript)
    try {
      const judgement = await api.judge(sceneId, turn.id, language.code, transcript)
      if (!alive.current) return
      const kept = replaces ? attempts.slice(0, -1) : attempts
      const tries = [...kept, { transcript, judgement, reply }]
      onTries(tries.map((t) => t.judgement))
      setAttempts(tries)
      setPhase({ at: 'result' })
    } catch (e) {
      if (alive.current) setPhase({ at: 'failed', transcript, replaces, message: messageOf(e), code: codeOf(e) })
    }
  }

  const readInstead = () => {
    setScript({ state: 'loading' })
    api.turnText(sceneId, turn.id, language.code).then(
      (value) => { setScript({ state: 'ready', value }); setHeard(true) },
      (e) => setScript({ state: 'error', message: messageOf(e) }),
    )
  }

  const listener = listenerOf(turn)
  const who = NAME[turn.speaker]
  const busy = clip.state === 'playing' || clip.state === 'loading'

  if (phase.at === 'result') {
    return (
      <div ref={root}>
        <Result
          key={attempts.length + attempts[attempts.length - 1].transcript}
          {...{ sceneId, language, turn, next, attempts, onNext }}
          onAgain={() => setPhase({ at: 'answer' })}
          onCorrect={() => setPhase({ at: 'answer', correcting: { transcript: attempts[attempts.length - 1].transcript, replaces: true } })}
          onReply={(i) => setAttempts((all) => all.map((a, n) => (n === i ? { ...a, reply: askReply(a.transcript) } : a)))}
        />
      </div>
    )
  }

  const listenButton = (
    <button type="button" className={heard ? 'secondary' : 'primary big'} onClick={busy ? clip.stop : clip.play}>
      {clip.state === 'loading' ? <><StopIcon />Loading the voice…</>
        : clip.state === 'playing' ? <><StopIcon />{heard ? 'Stop' : 'I’ve heard enough'}</>
        : <><PlayIcon />{heard ? `Hear ${NAME_MID[turn.speaker]} again` : `Hear ${NAME_MID[turn.speaker]}`}</>}
    </button>
  )
  const answering = phase.at === 'answer'
  return (
    <div ref={root} className="turn">
      <Stage
        lit={answering && !heard ? turn.speaker : listener}
        speaking={clip.state === 'playing' ? turn.speaker : null}
        middle={<p className="you-tag">You</p>}
      />
      <div className="apron">
        {phase.at === 'judging' && <Judging facts={turn.unit_count} />}
        {phase.at === 'failed' && phase.code === 'wrong_language' && (
          <Problem
            title={`Try that in ${langName(turn.answer_lang)}.`}
            message={phase.message}
            actions={[
              ['Answer again', () => setPhase({ at: 'answer', correcting: { replaces: phase.replaces } })],
              ['Edit my words', () => setPhase({ at: 'answer', correcting: phase })],
              ['Skip this turn', onNext],
            ]}
          />
        )}
        {phase.at === 'failed' && phase.code !== 'wrong_language' && (
          <Problem
            title="We couldn’t check that."
            message={`${phase.message} Your words are safe, and nothing was counted.`}
            actions={[
              ['Check it again', () => send(phase.transcript, phase.replaces)],
              ['Edit my words', () => setPhase({ at: 'answer', correcting: phase })],
              ['Skip this turn', onNext],
            ]}
          />
        )}
        {answering && (
          <>
            {script?.state === 'ready' ? (
              <div className="paper sheet">
                <h2>{who} says</h2>
                <p lang={turn.speak_lang}>{script.value}</p>
              </div>
            ) : script?.state === 'loading' ? (
              <Waiting>Fetching the words…</Waiting>
            ) : clip.state === 'error' ? (
              <Problem
                title={`We couldn’t play ${NAME_MID[turn.speaker]}’s voice.`}
                message={script?.message ?? clip.error}
                actions={[['Try again', clip.play], ['Read it instead', readInstead], ['Skip this turn', onNext]]}
              />
            ) : (
              !heard && (
                <div className="listen">
                  <h1 tabIndex={-1} data-focus>{clip.state === 'playing' ? `${who} is speaking.` : `Listen to ${NAME_MID[turn.speaker]}.`}</h1>
                  <p className="hint">
                    {turn.speaker === 'dadi' ? 'She' : 'The doctor'} will say {plural(turn.unit_count, 'thing')} in {langName(turn.speak_lang)}. Then you tell {NAME_MID[listener]} in {langName(turn.answer_lang)}.
                  </p>
                  {clip.state === 'blocked' && <p className="hint strong" role="alert">Your browser held the sound back. Press play once more.</p>}
                  {listenButton}
                </div>
              )
            )}
            {heard && (
              <Answer
                sceneId={sceneId}
                lang={language.code}
                turn={turn}
                correcting={phase.correcting?.transcript}
                tip={attempts.length && !phase.correcting?.replaces ? mostLost(attempts[attempts.length - 1].judgement.units) : null}
                replay={script ? null : listenButton}
                onVoice={clip.stop}
                onSend={(t) => send(t, phase.correcting?.replaces ?? false)}
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}

function Judging({ facts }: { facts: number }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(t)
  }, [])
  return (
    <>
      <div className="blank-slips" aria-hidden="true">{Array.from({ length: facts }, (_, i) => <i key={i} />)}</div>
      <Waiting>{slow ? 'Still checking. This one is taking longer than usual.' : `Checking which of the ${facts} facts crossed…`}</Waiting>
    </>
  )
}

interface ResultProps {
  sceneId: string
  language: Language
  turn: TurnInfo
  next: TurnInfo | undefined
  attempts: Attempt[]
  onAgain: () => void
  onCorrect: () => void
  onReply: (attempt: number) => void
  onNext: () => void
}

function Result({ sceneId, language, turn, next, attempts, onAgain, onCorrect, onReply, onNext }: ResultProps) {
  const [settled, setSettled] = useState(false)
  const [replying, setReplying] = useState(false)
  const [model, setModel] = useState<Loaded<string> | null>(null)
  const replies = useRef<HTMLElement>(null)
  const modelSheet = useRef<HTMLDivElement>(null)
  const last = attempts.length - 1
  const { transcript, judgement } = attempts[last]
  const listener = listenerOf(turn)
  const lost = mostLost(judgement.units)

  const showReplies = () => replies.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
  const showLoadedReply = () => {
    const top = replies.current?.getBoundingClientRect().top ?? -1
    // Leave the page alone if they scrolled away while it loaded.
    if (top >= -1 && top < window.innerHeight) showReplies()
  }
  useEffect(() => {
    if (!replying) return
    replies.current?.focus({ preventScroll: true })
    showReplies()
  }, [replying])

  useEffect(() => {
    if (model?.state !== 'ready') return
    modelSheet.current?.focus({ preventScroll: true })
    modelSheet.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'nearest' })
  }, [model?.state])

  const showModel = () => {
    setModel({ state: 'loading' })
    api.modelAnswer(sceneId, turn.id, language.code).then(
      (value) => setModel({ state: 'ready', value }),
      (e) => setModel({ state: 'error', message: messageOf(e) }),
    )
  }

  const reply = (i: number, label?: string) => (
    <ReplyCard
      key={i} from={listener} lang={language.code} label={label} autoPlay={i === last}
      promise={attempts[i].reply} onRetry={() => onReply(i)} onShown={i === last ? showLoadedReply : undefined}
    />
  )

  return (
    <div className="result">
      <Bridge
        judgement={judgement} speaker={turn.speaker} listener={listener} onSettled={() => setSettled(true)}
        action={!replying && (
          <button className="primary big" onClick={() => setReplying(true)}><PlayIcon />Hear what {NAME_MID[listener]} {listener === 'dadi' ? 'understood' : 'says back'}</button>
        )}
      />
      <p className="sr-only" role="status">
        {settled && judgement.units.map((u) => `${u.label}: ${{ intact: 'arrived', changed: 'something different arrived', missing: 'fell', unclear: 'couldn’t tell, not counted' }[u.status]}.`).join(' ')}
      </p>
      {settled && (
        <>
          {replying && (
            <>
              <section ref={replies} tabIndex={-1} className={`replies ${last ? 'pair' : ''}`} aria-label={`${NAME[listener]}’s reply`}>
                <h2>{last ? 'Different words, different answer?' : `${NAME[listener]} only knows what you said.`}</h2>
                <div className="cards">
                  {last > 0 && reply(0, 'The first time')}
                  {reply(last, last ? 'This time' : undefined)}
                </div>
              </section>
              {lost && <Tip category={lost} />}
              <div className="row centre">
                <button className={lost ? 'primary big' : 'secondary'} onClick={onAgain}>Try this turn again</button>
                <button className={lost ? 'secondary' : 'primary big'} onClick={onNext}>
                  {next ? (next.speaker === 'dadi' ? 'Next, Dadi speaks' : 'Next, the doctor speaks') : 'See how you did'}
                </button>
                {!model && <button className="quiet" onClick={showModel}>Show a model answer</button>}
              </div>
              {lost && next && <p className="hint carry-on">For practice, the next turn carries on as if everything had crossed.</p>}
              {model?.state === 'loading' && <Waiting>Fetching a model answer…</Waiting>}
              {model?.state === 'error' && <Problem title="The model answer didn’t load." message={model.message} actions={[['Try again', showModel]]} />}
              {model?.state === 'ready' && (
                <div ref={modelSheet} tabIndex={-1} className="paper sheet model">
                  <h2>One way to say all of it</h2>
                  <p lang={turn.answer_lang}>{model.value}</p>
                  {turn.speaker === 'doctor' && !language.reviewed && <p className="note">Machine-translated</p>}
                </div>
              )}
            </>
          )}
          <section className={`compare from-${turn.speaker}`} aria-label="What was said">
            <div className="paper sheet original">
              <h2>{NAME[turn.speaker]} said</h2>
              <p lang={turn.speak_lang}>{judgement.source_text}</p>
              {judgement.source_text_en && <p className="translation" lang="en">{judgement.source_text_en}</p>}
              {turn.speaker === 'dadi' && !language.reviewed && <p className="note">Not yet checked by a native speaker</p>}
            </div>
            <div className="paper sheet yours">
              <h2>You said</h2>
              <p>{transcript}</p>
              <button className="on-paper" onClick={onCorrect}>That’s not what I said</button>
            </div>
          </section>
          {judgement.additions.length > 0 && (
            <p className="additions">Possibly not in the original: {judgement.additions.map((a) => `“${a}”`).join(', ')}. This check can be wrong.</p>
          )}
        </>
      )}
    </div>
  )
}

