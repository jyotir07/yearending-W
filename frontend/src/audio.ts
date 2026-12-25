import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from './api.ts'

export type ClipState = 'idle' | 'loading' | 'playing' | 'ended' | 'blocked' | 'error'

export function useClip(load: () => Promise<Blob>) {
  const [state, setState] = useState<ClipState>('idle')
  const [error, setError] = useState('')
  const audio = useRef<HTMLAudioElement | null>(null)
  const url = useRef('')
  const run = useRef(0)
  const loader = useRef(load)
  loader.current = load
  const pending = useRef<Promise<Blob> | null>(null)

  const fetchClip = useCallback(() => {
    pending.current ??= loader.current()
    pending.current.catch(() => (pending.current = null))
    return pending.current
  }, [])

  const play = useCallback(async () => {
    const id = ++run.current
    const current = () => id === run.current
    setState('loading')
    try {
      if (!url.current) {
        const blob = await fetchClip()
        if (!current()) return
        url.current = URL.createObjectURL(blob)
      }
      const el = (audio.current ??= new Audio())
      el.onended = () => current() && setState('ended')
      el.src = url.current
      await el.play()
      if (current()) setState('playing')
    } catch (e) {
      if (!current()) return
      if (e instanceof DOMException && e.name === 'NotAllowedError') return setState('blocked')
      setError(e instanceof DOMException ? 'This audio wouldn’t play in your browser.' : messageOf(e))
      setState('error')
    }
  }, [fetchClip])

  const stop = useCallback(() => {
    run.current++
    audio.current?.pause()
    setState((s) => (s === 'playing' || s === 'loading' ? 'ended' : s))
  }, [])

  useEffect(
    () => () => {
      run.current++
      audio.current?.pause()
      if (url.current) URL.revokeObjectURL(url.current)
      url.current = ''
    },
    [],
  )

  return { state, error, play, stop, preload: fetchClip }
}

export function mp3Blob(base64: string) {
  return new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'audio/mpeg' })
}

export const MAX_SECONDS = 30
// The server rejects anything over 30 s, and the recorder takes a moment to stop.
const STOP_AT = 29.5
export const METER_BARS = 36
const SILENCE_PEAK = 0.01

export const canRecord = () => !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

export function useRecorder(onDone: (audio: Blob) => void) {
  const [state, setState] = useState<'idle' | 'asking' | 'recording'>('idle')
  const [seconds, setSeconds] = useState(0)
  const [levels, setLevels] = useState<number[]>([])
  const [error, setError] = useState<{ message: string; noMic: boolean } | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const alive = useRef(true)
  const wanted = useRef(0)
  const done = useRef(onDone)
  done.current = onDone

  const start = useCallback(async () => {
    const attempt = ++wanted.current
    setError(null)
    setState('asking')
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (e) {
      if (!alive.current || attempt !== wanted.current) return
      const name = e instanceof DOMException ? e.name : ''
      setState('idle')
      setError({
        noMic: true,
        message:
          name === 'NotAllowedError' ? 'Your browser is blocking the microphone for this page.'
          : name === 'NotFoundError' ? 'We couldn’t find a microphone.'
          : 'The microphone wouldn’t start. Another app may be using it.',
      })
      return
    }
    const release = () => stream.getTracks().forEach((t) => t.stop())
    if (!alive.current || attempt !== wanted.current) return release()

    let context: AudioContext
    let rec: MediaRecorder
    try {
      context = new AudioContext()
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((m) => MediaRecorder.isTypeSupported(m))
      rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    } catch {
      release()
      setState('idle')
      setError({ noMic: true, message: 'This browser can’t record sound.' })
      return
    }
    const analyser = context.createAnalyser()
    context.createMediaStreamSource(stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    let peak = 0
    let metered = false

    recorder.current = rec
    const chunks: Blob[] = []
    const startedAt = performance.now()

    const timer = setInterval(() => {
      if (context.state === 'running') {
        metered = true
        analyser.getFloatTimeDomainData(samples)
        const level = samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
        peak = Math.max(peak, level)
        setLevels((l) => [...l.slice(1 - METER_BARS), level])
      }
      const elapsed = (performance.now() - startedAt) / 1000
      setSeconds(Math.min(MAX_SECONDS, Math.round(elapsed)))
      if (elapsed >= STOP_AT && rec.state === 'recording') rec.stop()
    }, 80)

    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    rec.onstop = () => {
      clearInterval(timer)
      release()
      void context.close()
      if (!alive.current) return
      setState('idle')
      const blob = new Blob(chunks, { type: rec.mimeType.split(';')[0] })
      if (!blob.size || (metered && peak < SILENCE_PEAK)) {
        setError({ noMic: false, message: 'That recording was silent. Check that the right microphone is on, then try again.' })
      } else {
        done.current(blob)
      }
    }
    setSeconds(0)
    setLevels([])
    rec.start()
    setState('recording')
  }, [])

  const stop = useCallback(() => {
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }, [])

  const cancel = useCallback(() => {
    wanted.current++
    setError(null)
    setState('idle')
  }, [])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (recorder.current?.state === 'recording') recorder.current.stop()
    }
  }, [])

  return { state, seconds, levels, error, start, stop, cancel }
}
