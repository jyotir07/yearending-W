import type { Api, Catalogue, Judgement, Reply, SceneInfo } from './types.ts'

export const MOCK = import.meta.env.VITE_MOCK === '1'

const TIMEOUT_MS = 45_000

class ServerError extends Error {
  code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.code = code
  }
}

const unreachable = (e: unknown): never => {
  if (e instanceof DOMException && e.name === 'TimeoutError') {
    throw new Error('This is taking too long, so we stopped waiting.')
  }
  throw new Error('We couldn’t reach the server. Check your connection.')
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(path, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(unreachable)
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ServerError(body?.error?.message ?? 'The server isn’t answering properly. Please try again in a moment.', body?.error?.code)
  }
  return res
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await request(path, init)
  try {
    return await res.json()
  } catch {
    throw new Error('The server sent something we couldn’t read.')
  }
}

const post = <T>(path: string, body: unknown) =>
  json<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

const q = encodeURIComponent

const http: Api = {
  catalogue: () => json<Catalogue>('/api/scenes'),
  scene: (id, lang) => json<SceneInfo>(`/api/scenes/${q(id)}?lang=${q(lang)}`),
  turnAudio: async (sceneId, turnId, lang) =>
    (await request(`/api/scenes/${q(sceneId)}/turns/${q(turnId)}/audio?lang=${q(lang)}`)).blob().catch(unreachable),
  turnText: async (sceneId, turnId, lang) =>
    (await json<{ text: string }>(`/api/scenes/${q(sceneId)}/turns/${q(turnId)}/text?lang=${q(lang)}`)).text,
  transcribe: async (audio, scene_id, turn_id, lang) => {
    const form = new FormData()
    form.append('audio', audio, audio.type.includes('mp4') ? 'speech.mp4' : audio.type.includes('ogg') ? 'speech.ogg' : 'speech.webm')
    form.append('scene_id', scene_id)
    form.append('turn_id', turn_id)
    form.append('lang', lang)
    return (await json<{ transcript: string }>('/api/transcribe', { method: 'POST', body: form })).transcript
  },
  judge: (scene_id, turn_id, lang, transcript) => post<Judgement>('/api/judge', { scene_id, turn_id, lang, transcript }),
  reply: (scene_id, turn_id, lang, transcript) => post<Reply>('/api/reply', { scene_id, turn_id, lang, transcript }),
  modelAnswer: async (scene_id, turn_id, lang) =>
    (await post<{ text: string }>('/api/model-answer', { scene_id, turn_id, lang })).text,
}

export const api: Api = MOCK ? (await import('./mock.ts')).mockApi : http

export const codeOf = (e: unknown) => (e instanceof ServerError ? e.code : undefined)
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')
