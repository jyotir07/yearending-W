export type Speaker = 'dadi' | 'doctor'
export type Status = 'intact' | 'changed' | 'missing' | 'unclear'
export type Category = 'number' | 'negation' | 'timing' | 'condition' | 'sensitive' | 'detail'

export interface SceneCard { id: string; title: string; summary: string; turn_count: number }
export interface Language { code: string; name: string; native_name: string; reviewed: boolean }
export interface Catalogue { scenes: SceneCard[]; languages: Language[] }

export interface TurnInfo {
  id: string
  speaker: Speaker
  speak_lang: string
  answer_lang: string
  unit_count: number
}
export interface SceneInfo { id: string; title: string; turns: TurnInfo[] }

export interface JudgedUnit { id: string; label: string; category: Category; status: Status; confidence: number }
export interface Judgement { source_text: string; source_text_en: string | null; units: JudgedUnit[]; additions: string[] }
export interface Reply { speaker: Speaker; text: string; text_en: string; audio_base64: string | null }

export interface Attempt { transcript: string; judgement: Judgement; reply: Promise<Reply> }

export interface Api {
  catalogue(): Promise<Catalogue>
  scene(id: string, lang: string): Promise<SceneInfo>
  turnAudio(sceneId: string, turnId: string, lang: string): Promise<Blob>
  turnText(sceneId: string, turnId: string, lang: string): Promise<string>
  transcribe(audio: Blob, sceneId: string, turnId: string, lang: string): Promise<string>
  judge(sceneId: string, turnId: string, lang: string, transcript: string): Promise<Judgement>
  reply(sceneId: string, turnId: string, lang: string, transcript: string): Promise<Reply>
  modelAnswer(sceneId: string, turnId: string, lang: string): Promise<string>
}
