# Dubhashi (दुभाषी, "interpreter")

**Practise speaking for someone you love, and see every fact you lost.**

> The doctor said: do **not** take two.
> Dadi heard: take two.
> You were the interpreter.

Practise interpreting between your grandparent and their doctor.

Built for the Sarvam Year-End Hackathon 2026. The full design is in [PROJECT.md](PROJECT.md).

## Updates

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

## Run it

You need Python 3.11 and a Sarvam API key.

```bash
git clone https://github.com/jyotir07/yearending-W.git
cd yearending-W
cp .env.example .env        # then add your key to .env
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt
cd backend
uvicorn app.main:app
```

Then open:
- http://localhost:8000/api/scenes/missed-tablets/turns/t1/audio to hear Dadi
- http://localhost:8000/docs to try every route, including uploading a recording to `/api/transcribe`

The key stays on the server. Run the tests from `backend/` with `pytest`; they don't call Sarvam.

## Please note

All patients are fictional. This is for practice only, never for live medical care or advice.
