# Dubhashi (दुभाषी, "interpreter")

**Practise speaking for someone you love, and see every fact you lost.**

> The doctor said: do **not** take two.
> Dadi heard: take two.
> You were the interpreter.

> Status: Building (26 Dec 2026), live at https://dubhashi-uey2.onrender.com. This is the full design. The README lists what works today.

## The problem

In many Indian families, a grown child or grandchild interprets between a grandparent and a doctor. They speak both languages but have never practised interpreting. They drop a number, soften something embarrassing, or lose a "not", and nobody in the room knows.

Dubhashi is a practice app for that skill. It is not a language tutor: the user already speaks both languages. All patients are fictional, and it must never be used for live medical care.

## How a turn works

1. **Listen.** Dadi or the doctor speaks. The text stays hidden.
2. **Interpret.** The user says it aloud in the other language, mixing languages naturally.
3. **See what crossed.** Each fact is a paper slip on a bridge. It arrives intact, arrives changed, or falls. Anything the user invented is shown too.
4. **Live with it.** The listener replies using only what the user actually said.
5. **Retry.** The user tries again, and the reply changes because the facts changed.

After the scene, the user sees their pattern, such as "You carry numbers. You drop what feels embarrassing."

## What each Sarvam product does

| Product | Job |
|---|---|
| Saaras v4 | Transcribes the user's code-mixed interpretation |
| Prism | Judges each fact as intact, changed, missing or unclear, with a probability |
| Sarvam 105B | Finds invented facts and writes the listener's reply from only what arrived |
| Bulbul | Voices Dadi and the doctor |
| Translate (Mayura) | Gives a model answer in Dadi's language when it is not Hindi |

## Scope

**In:** three scenes of about four turns, both directions, one-tap retry, end-of-scene pattern. Dadi speaks Hindi first; then Kannada, Tamil, Telugu, Bengali and Marathi. The doctor speaks English.

**Out:** accounts, live interpreting, generated scenes, medical advice.

**Must never happen:** telling someone they dropped a fact they said. When unsure, the app says "unclear" and does not count it. The transcript is always shown, with an "I said something else" correction.

## Architecture

- `backend/`: FastAPI. Holds the Sarvam key, calls Sarvam, caches generated audio and translations.
- `frontend/`: React, TypeScript and Vite. It never sees the key.
- `evals/`: labelled interpretations and the script that measures judging accuracy.

Facts in each scene are written by hand, so no model has to guess what the speaker meant.

### Scene file: `backend/app/scenes/<id>.json`

```json
{
  "id": "missed-tablets",
  "title": "The missed tablets",
  "summary": "One sentence shown on the scene card.",
  "turns": [{
    "id": "t1",
    "speaker": "dadi",
    "text": {"en-IN": "...", "hi-IN": "..."},
    "units": [{
      "id": "t1-cost",
      "fact": "She stopped the tablets because they cost too much",
      "label": "Stopped because of cost",
      "category": "sensitive"
    }]
  }]
}
```

`speaker` is `dadi` or `doctor`. `category` is `number`, `negation`, `timing`, `condition`, `sensitive` or `detail`.

### HTTP API

`lang` is Dadi's language, such as `hi-IN`. Errors return `{"error": {"code": "...", "message": "..."}}`, with a message fit to show the user.

| Route | Input | Output |
|---|---|---|
| `GET /api/health` | | `{ok}` |
| `GET /api/scenes` | | `{scenes: [{id, title, summary, turn_count}], languages: [{code, name, native_name, reviewed}]}` |
| `GET /api/scenes/{id}?lang=` | | `{id, title, turns: [{id, speaker, speak_lang, answer_lang, unit_count}]}` |
| `GET /api/scenes/{id}/turns/{turn_id}/audio?lang=` | | `audio/mpeg` |
| `GET /api/scenes/{id}/turns/{turn_id}/text?lang=` | | `{text}`, shown only if the voice won't play |
| `POST /api/transcribe` | multipart `audio`, `scene_id`, `turn_id`, `lang` | `{transcript}` |
| `POST /api/judge` | `{scene_id, turn_id, lang, transcript}` | `{source_text, source_text_en, units: [{id, label, category, status, confidence}], additions: [string]}` |
| `POST /api/reply` | `{scene_id, turn_id, lang, transcript}` | `{speaker, text, text_en, audio_base64}` |
| `POST /api/model-answer` | `{scene_id, turn_id, lang}` | `{text}` |

`judge` and `reply` return 422 `wrong_language` when the answer is not in the listener's language. The page sends each answer to both, so the refused `reply` is not counted towards the visitor's day. Any route that can cost money returns 429 `visitor_limit` when one visitor has used up their requests for the day.

`source_text_en` is the English version of Dadi's line, or null when the doctor spoke. `status` is `intact`, `changed`, `missing` or `unclear`. `audio_base64` is MP3, or null if speech failed. `reviewed` is false for languages no native speaker has checked yet, and the interface says so.

## Accuracy bar

On labelled interpretations, before the judge is trusted:

- at least 90% of planted errors caught
- at most 5% of correct facts marked changed or missing
- judging finished within 6 seconds for most turns

Real results, including failures, go in the README.
