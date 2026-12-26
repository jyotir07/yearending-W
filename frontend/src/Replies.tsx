import { useEffect, useState } from 'react'
import { messageOf } from './api.ts'
import { mp3Blob, useClip } from './audio.ts'
import type { Loaded } from './hooks.ts'
import { PlayIcon, StopIcon } from './Icons.tsx'
import { NAME, NAME_MID } from './names.ts'
import { Problem, Waiting } from './Parts.tsx'
import type { Reply, Speaker } from './types.ts'

interface Props {
  from: Speaker
  lang: string
  label?: string
  autoPlay: boolean
  promise: Promise<Reply>
  onRetry: () => void
  onHeard?: () => void
  /** Called once the reply, or the reason there is none, is on the page. */
  onShown?: () => void
}

export function ReplyCard({ from, promise, onRetry, onHeard, onShown, ...rest }: Props) {
  const [reply, setReply] = useState<Loaded<Reply>>({ state: 'loading' })
  useEffect(() => {
    let live = true
    setReply({ state: 'loading' })
    promise.then(
      (value) => live && setReply({ state: 'ready', value }),
      (e) => live && setReply({ state: 'error', message: messageOf(e) }),
    )
    return () => { live = false }
  }, [promise])
  useEffect(() => { if (reply.state !== 'loading') onShown?.() }, [reply.state])

  if (reply.state === 'loading') return <Waiting>{NAME[from]} is thinking about what you said…</Waiting>
  if (reply.state === 'error') return <Problem title={`We couldn’t get ${NAME_MID[from]}’s reply.`} message={reply.message} actions={[['Try again', onRetry]]} />
  return <Spoken reply={reply.value} from={from} {...rest} />
}

function Spoken({ reply, from, lang, label, autoPlay }: { reply: Reply; from: Speaker; lang: string; label?: string; autoPlay: boolean }) {
  const { audio_base64: audio, text, text_en } = reply
  const clip = useClip(async () => mp3Blob(audio!))
  const { play } = clip
  useEffect(() => {
    if (audio && autoPlay) void play()
  }, [audio, autoPlay, play])

  const busy = clip.state === 'playing' || clip.state === 'loading'
  return (
    <figure className={`reply paper ${from}`}>
      <figcaption>{label ? `${label}, ${NAME_MID[from]} said` : `${NAME[from]} says`}</figcaption>
      <blockquote lang={from === 'dadi' ? lang : 'en'}>{text}</blockquote>
      {text_en && text_en !== text && <p className="translation">{text_en}</p>}
      {audio
        ? <button className="on-paper" onClick={busy ? clip.stop : play}>{busy ? <><StopIcon />Stop</> : <><PlayIcon />{clip.state === 'ended' ? 'Play again' : 'Play'}</>}</button>
        : <p className="note">We couldn’t voice this one, so here it is in writing.</p>}
      {clip.state === 'error' && <p className="note" role="alert">{clip.error}</p>}
    </figure>
  )
}
