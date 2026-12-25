import type { Speaker, TurnInfo } from './types.ts'

export const NAME: Record<Speaker, string> = { dadi: 'Dadi', doctor: 'The doctor' }
export const NAME_MID: Record<Speaker, string> = { dadi: 'Dadi', doctor: 'the doctor' }
export const listenerOf = (t: TurnInfo): Speaker => (t.speaker === 'dadi' ? 'doctor' : 'dadi')

const english = new Intl.DisplayNames(['en'], { type: 'language' })
export const langName = (code: string) => english.of(code.split('-')[0]) ?? code

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
