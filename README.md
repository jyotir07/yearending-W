# Dubhashi (दुभाषी, "interpreter")

**Practise speaking for someone you love, and see every fact you lost.**

> The doctor said: do **not** take two.
> Dadi heard: take two.
> You were the interpreter.

Practise interpreting between your grandparent and their doctor.

**[Try it live](https://dubhashi-uey2.onrender.com)**. It runs on a free server, so the first visit can take up to a minute to wake.

![The opening: the doctor says "Do not take two", the word "not" falls into the gap, and Dadi hears "दो ले लेना", take two](docs/opening.png)

![A turn in Dubhashi: four facts reach Dadi, one falls into the gap, and "do not take two if you miss one" arrives as something different](docs/turn.png)

Built for the Sarvam Year-End Hackathon 2026. The full design is in [PROJECT.md](PROJECT.md).

## Updates

### 29 December: Shipped

- Shared links now show a picture that explains the idea
- After a retry on a phone, the new reply comes first and the old one stays below as a reminder
- The opening works on phones held sideways

Next: testing on real phones and with more people, and a demo video.

### 28 December: easier on a phone, and harder to fool

- Gave it to a college friend with no explanation. They didn't get stuck, and were surprised that it catches what gets lost between two languages. The opening only showed English, so now what Dadi hears is in Hindi
- On phones, you see what fell before you hear the reply, and "Try this turn again" sits right under it
- The opening fits on small phones and short laptop screens without scrolling
- Catches made-up facts slipped into a sentence about a real one: 24 of 24, up from 17 of 24 ([details](#how-accurate-is-it))
- An answer in the wrong language counts once towards the daily limit, not twice

### 27 December: more languages tested

- Checked judging in Kannada, Tamil, Telugu, Bengali and Marathi: all 20 planted mistakes caught, and no correct fact marked wrong
- Better at spotting things you made up: 5 of 5 on fresh cases, with 1 false alarm in 6 correct answers
- If the voice won't play in your browser, you can read the line instead
- Repeating the line in the same language no longer counts as interpreting
- After a mistake you get one tip, and the ending shows how much your retries improved

### 26 December: you can play it

- The full practice loop runs in the browser: listen, speak, check what was heard, watch the facts cross, hear the reply, try again
- Each fact is checked and marked as intact, changed, missing or unclear
- The listener replies using only what you said. Tell Dadi "take two" and she says she will; correct it and she says she won't
- Dadi also speaks Kannada, Tamil, Telugu, Bengali and Marathi. Native speakers haven't checked these lines yet
- It is live at [dubhashi-uey2.onrender.com](https://dubhashi-uey2.onrender.com)
- First test with a real voice: 19 of 20 planted mistakes caught, and no correct fact marked wrong

### 25 December: Started

Many of us interpret for a grandparent at the doctor's without ever having practised it. Dubhashi is a practice app for that skill: you hear one side, say it in the other language, and see which facts got across, changed or got lost.

Working today (backend):
- Three fictional doctor visits, voiced with Bulbul v4 Flash
- Spoken answers transcribed with Saaras v4, including mixed Hindi and English

Next: checking each fact with Prism, replies from Sarvam 105B based only on what you said, and the web interface.

Track: Learn a New Skill

## Where Sarvam is used

| Product | Job | Code |
|---|---|---|
| Bulbul v4 Flash | Voices Dadi and the doctor | `text_to_speech` in [sarvam.py](backend/app/sarvam.py), called from [audio.py](backend/app/audio.py) |
| Saaras v4 | Transcribes your interpretation | `speech_to_text` in [sarvam.py](backend/app/sarvam.py), called from [main.py](backend/app/main.py) |
| Prism | Judges whether each fact got across, and confirms invented ones | [judge.py](backend/app/judge.py) |
| Sarvam 105B | Finds invented facts, and writes the listener's reply | [judge.py](backend/app/judge.py) and [reply.py](backend/app/reply.py) |
| Mayura | Gives a model answer in Dadi's language when it isn't Hindi | [translation.py](backend/app/translation.py) |

## How accurate is it?

Measured on labelled interpretations with planted mistakes. We wrote the cases and labels ourselves.

| Test | Mistakes caught | Correct facts wrongly flagged |
|---|---|---|
| Held-out written answers, Hindi and English (102 facts) | 23 of 26 | 0 of 76 |
| Written answers in Dadi's five other languages (90 facts) | 20 of 20 | 0 of 70 |
| Synthetic speech (34 facts) | 12 of 13 | 0 of 21 |
| Real voice (69 facts) | 18 of 20 | 0 of 49 |

An earlier synthetic speech run wrongly flagged 2 of 21 facts because words were misheard, so the app shows you the transcript to correct before judging it. The real voice test is one person reading 12 prepared answers, so other voices, accents and noisy rooms may do worse. The two mistakes it missed there were marked unclear.

Scores move by a fact or so between runs: the held-out answers have scored 23 and 24, and the real voice 18 and 19. "Caught" means marked as changed or missing. It named the right one of the two for 20 of the 23 held-out mistakes it caught.

Native speakers haven't checked the answers in the five other languages.

Invented facts are judged separately. On 28 December we wrote 16 harder answers, with the invented part tucked into a sentence about a real fact, and changed the check without running it on them. Then we ran the old and new versions on them three times each:

| Check | Invented facts caught | Clean answers wrongly flagged |
|---|---|---|
| Before | 17 of 24 | 5 of 24 |
| After | 24 of 24 | 0 of 24 |

It isn't perfect. On the held-out answers it caught 3 of 3 but flagged 1 of 15 answers with nothing planted in them, so the app says this check can be wrong. The cases and results are in [evals](evals).

## Run it

You need Python 3.11, Node 24 and a Sarvam API key.

```bash
git clone https://github.com/jyotir07/yearending-W.git
cd yearending-W
cp .env.example .env        # then add your key to .env

python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt

cd frontend && npm ci && npm run build
cd ../backend && uvicorn app.main:app
```

Open http://localhost:8000. Allow the microphone, or choose to type instead.

The key stays on the server. To run the tests, which don't call Sarvam, use `pytest` in `backend/` and `npm test` in `frontend/`.

## Please note

All patients are fictional. This is for practice only, never for live medical care or advice.
