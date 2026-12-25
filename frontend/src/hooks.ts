import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from './api.ts'

export type Loaded<T> = { state: 'loading' } | { state: 'ready'; value: T } | { state: 'error'; message: string }

export function useLoad<T>(load: () => Promise<T>) {
  const [result, setResult] = useState<Loaded<T>>({ state: 'loading' })
  const run = useRef(0)
  const loader = useRef(load)
  loader.current = load

  const reload = useCallback(() => {
    const id = ++run.current
    setResult({ state: 'loading' })
    loader.current().then(
      (value) => id === run.current && setResult({ state: 'ready', value }),
      (e) => id === run.current && setResult({ state: 'error', message: messageOf(e) }),
    )
  }, [])

  useEffect(() => {
    reload()
    return () => { run.current++ }
  }, [reload])

  return { result, reload }
}

/** Moves focus to the step's heading, so keyboard and screen-reader users land on what changed. */
export function useStepFocus<T extends HTMLElement>(step: unknown) {
  const ref = useRef<T>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [step])
  return ref
}
