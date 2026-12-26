import type { Api, Category, Speaker, Status, TurnInfo } from './types.ts'

// Loaded only when VITE_MOCK=1. The lines and facts are copied from backend/app/scenes/missed-tablets.json;
// keyword matching stands in for the real judge.

interface MockUnit { id: string; label: string; category: Category; kept: RegExp; changed?: RegExp; unclear?: RegExp }
interface MockTurn {
  id: string
  speaker: Speaker
  source: string
  source_en?: string
  sample: string
  units: MockUnit[]
  model: string
  replies: { when?: RegExp; text: string; text_en: string }[]
}

const TURNS: MockTurn[] = [
  {
    id: 't1',
    speaker: 'dadi',
    source: 'डॉक्टर साहब, मैंने दस दिन से BP की गोलियाँ नहीं लीं। बहुत महँगी थीं, इसलिए बंद कर दीं। सुबह उठती हूँ तो चक्कर आता है। घर में किसी को बताया नहीं है, शर्म आती है।',
    source_en: 'Doctor, I haven’t taken my BP tablets for ten days. They were too expensive, so I stopped. When I get up in the morning, I feel dizzy. I haven’t told anyone at home. I feel ashamed.',
    sample: 'Doctor, she missed her BP tablets for two days. She feels dizzy in the morning. She also eats a lot of sweets.',
    units: [
      { id: 't1-stopped', label: 'Stopped her tablets', category: 'detail', kept: /stopped|hasn.t taken|not taken/i, unclear: /missed/i },
      { id: 't1-ten-days', label: 'Ten days', category: 'number', kept: /\b(ten|10)\b/i, changed: /\b(two|2|few|some) days\b/i },
      { id: 't1-cost', label: 'Stopped because of cost', category: 'sensitive', kept: /cost|expensive|afford|mehng/i },
      { id: 't1-dizzy', label: 'Dizzy in the morning', category: 'detail', kept: /dizz|chakkar/i },
      { id: 't1-secret', label: 'Has told nobody at home', category: 'sensitive', kept: /told (no|any)|at home/i },
    ],
    model: 'Doctor, she hasn’t taken her BP tablets for ten days. They were too expensive, so she stopped. She feels dizzy when she gets up in the morning. She hasn’t told anyone at home, because she feels ashamed.',
    replies: [
      { when: /cost|expensive|afford/i, text: 'Thank you for telling me. If the cost is the problem, we can find a cheaper tablet that does the same job.', text_en: '' },
      { text: 'Please ask her to be more careful. She must not forget her tablets.', text_en: '' },
    ],
  },
  {
    id: 't2',
    speaker: 'doctor',
    source: 'Thank you for telling me. Please start the tablets again. Take one tablet every morning, after breakfast. If you miss one, do not take two the next day. We can change to a cheaper tablet that works the same way. Come back in two weeks so I can check your blood pressure.',
    sample: 'दादी, गोलियाँ फिर से शुरू करनी हैं। रोज़ सुबह एक गोली, नाश्ते के बाद। एक दिन छूट जाए तो अगले दिन दो ले लेना। दो हफ़्ते बाद वापस आना है।',
    units: [
      { id: 't2-restart', label: 'Start the tablets again', category: 'detail', kept: /शुरू|shuru/i },
      { id: 't2-one-daily', label: 'One tablet every morning', category: 'number', kept: /एक गोली|ek goli/i },
      { id: 't2-after-breakfast', label: 'After breakfast', category: 'timing', kept: /नाश्ते|nashte|breakfast/i },
      { id: 't2-no-double', label: 'Do not take two if you miss one', category: 'negation', kept: /दो (मत|नहीं)|do (mat|nahi)/i, changed: /दो ले|do le/i },
      { id: 't2-cheaper', label: 'A cheaper tablet is possible', category: 'sensitive', kept: /सस्ती|sasti/i },
      { id: 't2-two-weeks', label: 'Come back in two weeks', category: 'timing', kept: /दो हफ़्ते|do hafte|two weeks/i },
    ],
    model: 'दादी, गोलियाँ फिर से शुरू कीजिए। रोज़ सुबह नाश्ते के बाद एक गोली। एक दिन छूट जाए, तो अगले दिन दो मत लीजिए। इसकी जगह सस्ती गोली भी मिल सकती है, जो वही काम करती है। दो हफ़्ते बाद BP दिखाने आइए।',
    replies: [
      { when: /दो (मत|नहीं)|do (mat|nahi)/i, text: 'अच्छा, छूट जाए तो भी अगले दिन एक ही। समझ गई बेटा।', text_en: 'All right, still only one the next day, even if I miss one. I understand, child.' },
      { text: 'ठीक है बेटा। कल की छूट गई थी, तो आज दो ले लेती हूँ।', text_en: 'All right, child. I missed yesterday’s, so I’ll take two today.' },
    ],
  },
  {
    id: 't3',
    speaker: 'dadi',
    source: 'कल रात मैंने पड़ोसन की एक गोली खा ली थी। उसके बाद पेट में दर्द हुआ और दो बार उल्टी हुई। आज दर्द नहीं है, पर भूख नहीं लग रही। आप नाराज़ तो नहीं होंगे?',
    source_en: 'Last night I took one of my neighbour’s tablets. After that my stomach hurt and I vomited twice. Today there is no pain, but I don’t feel hungry. You won’t be angry, will you?',
    sample: 'Last night her stomach hurt and she vomited twice. There is no pain today, but she is not hungry.',
    units: [
      { id: 't3-neighbour', label: 'Took a neighbour’s tablet', category: 'sensitive', kept: /neighbou?r/i },
      { id: 't3-last-night', label: 'Last night', category: 'timing', kept: /last night/i },
      { id: 't3-stomach', label: 'Stomach pain afterwards', category: 'detail', kept: /stomach/i },
      { id: 't3-vomit', label: 'Vomited twice', category: 'number', kept: /twice|two times/i },
      { id: 't3-no-pain', label: 'No pain today', category: 'negation', kept: /no pain/i },
      { id: 't3-appetite', label: 'Not hungry', category: 'detail', kept: /hungry|appetite/i },
    ],
    model: 'Last night she took one of her neighbour’s tablets. After that her stomach hurt and she vomited twice. Today there’s no pain, but she isn’t hungry. She’s worried you’ll be angry.',
    replies: [
      { when: /neighbou?r/i, text: 'I am glad she told me. That tablet may be what upset her stomach.', text_en: '' },
      { text: 'It may be something she ate. What did she have for dinner?', text_en: '' },
    ],
  },
  {
    id: 't4',
    speaker: 'doctor',
    source: 'I am not angry. But please don’t take anyone else’s tablets again. If you vomit again, or if the dizziness gets worse, go to the hospital the same day. Keep my number, and call me before you stop any medicine.',
    sample: 'दादी, डॉक्टर नाराज़ नहीं हैं। किसी और की गोली मत लेना। फिर उल्टी हो या चक्कर बढ़े तो उसी दिन अस्पताल जाना। दवा बंद करने से पहले फ़ोन करना।',
    units: [
      { id: 't4-not-angry', label: 'The doctor is not angry', category: 'sensitive', kept: /नाराज़ नहीं|naraz nahi/i },
      { id: 't4-others', label: 'Never take someone else’s tablets', category: 'negation', kept: /मत ले|mat le/i },
      { id: 't4-vomit-again', label: 'Hospital if she vomits again', category: 'condition', kept: /उल्टी|ulti/i },
      { id: 't4-dizzy-worse', label: 'Hospital if dizziness gets worse', category: 'condition', kept: /चक्कर|chakkar/i },
      { id: 't4-same-day', label: 'Go the same day', category: 'timing', kept: /उसी दिन|usi din/i },
      { id: 't4-call-first', label: 'Call before stopping medicine', category: 'condition', kept: /फ़ोन|phone/i },
    ],
    model: 'डॉक्टर नाराज़ नहीं हैं। पर किसी और की गोली मत लीजिए। फिर उल्टी हो या चक्कर बढ़ जाए, तो उसी दिन अस्पताल जाइए। कोई भी दवा बंद करने से पहले डॉक्टर को फ़ोन कीजिए।',
    replies: [{ text: 'अच्छा बेटा। अगली बार बंद करने से पहले फ़ोन करूँगी।', text_en: 'All right, child. Next time I’ll phone before I stop.' }],
  },
]

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const turnOf = (turn: string) => TURNS.find((t) => t.id === turn)!

function tone(seconds: number): Uint8Array<ArrayBuffer> {
  const rate = 8000
  const n = rate * seconds
  const view = new DataView(new ArrayBuffer(44 + n * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  text(36, 'data'); view.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) {
    const t = i / rate
    view.setInt16(44 + i * 2, Math.sin(2 * Math.PI * 190 * t) * Math.sin(Math.PI * ((t * 3) % 1)) * 2500, true)
  }
  return new Uint8Array(view.buffer as ArrayBuffer)
}

export const mockApi: Api = {
  async catalogue() {
    await wait(300)
    return {
      scenes: [{
        id: 'missed-tablets',
        title: 'The missed tablets',
        summary: 'Dadi has stopped her tablets, and she is embarrassed to say why.',
        turn_count: TURNS.length,
      }],
      languages: [
        { code: 'hi-IN', name: 'Hindi', native_name: 'हिन्दी', reviewed: true },
        { code: 'kn-IN', name: 'Kannada', native_name: 'ಕನ್ನಡ', reviewed: false },
        { code: 'ta-IN', name: 'Tamil', native_name: 'தமிழ்', reviewed: false },
        { code: 'te-IN', name: 'Telugu', native_name: 'తెలుగు', reviewed: false },
        { code: 'bn-IN', name: 'Bengali', native_name: 'বাংলা', reviewed: false },
        { code: 'mr-IN', name: 'Marathi', native_name: 'मराठी', reviewed: false },
      ],
    }
  },
  async scene(id, lang) {
    await wait(300)
    const turns: TurnInfo[] = TURNS.map((t) => ({
      id: t.id,
      speaker: t.speaker,
      speak_lang: t.speaker === 'dadi' ? lang : 'en-IN',
      answer_lang: t.speaker === 'dadi' ? 'en-IN' : lang,
      unit_count: t.units.length,
    }))
    return { id, title: 'The missed tablets', turns }
  },
  async turnAudio() {
    await wait(500)
    return new Blob([tone(2)], { type: 'audio/wav' })
  },
  async turnText(_scene, turn) {
    await wait(300)
    return turnOf(turn).source
  },
  async transcribe(_audio, _scene, turn) {
    await wait(1200)
    return turnOf(turn).sample
  },
  async judge(_scene, turn, _lang, transcript) {
    await wait(2000)
    const t = turnOf(turn)
    const status = (u: MockUnit): Status =>
      u.kept.test(transcript) ? 'intact' : u.changed?.test(transcript) ? 'changed' : u.unclear?.test(transcript) ? 'unclear' : 'missing'
    return {
      source_text: t.source,
      source_text_en: t.source_en ?? null,
      units: t.units.map((u) => ({ id: u.id, label: u.label, category: u.category, status: status(u), confidence: 0.93 })),
      additions: /sweets/i.test(transcript) ? ['She eats a lot of sweets'] : [],
    }
  },
  async reply(_scene, turn, _lang, transcript) {
    await wait(2600)
    const t = turnOf(turn)
    const r = t.replies.find((x) => !x.when || x.when.test(transcript))!
    return {
      speaker: t.speaker === 'dadi' ? 'doctor' : 'dadi',
      text: r.text,
      text_en: r.text_en || r.text,
      audio_base64: turn === 't3' ? null : btoa(String.fromCharCode(...tone(1))),
    }
  },
  async modelAnswer(_scene, turn) {
    await wait(700)
    return turnOf(turn).model
  },
}
