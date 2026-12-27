"""Measure judging accuracy on labelled interpretations. Calls the real Sarvam APIs.

python evals/run.py tuning
python evals/run.py held_out
python evals/run.py audio      voices the held-out cases marked "audio" and transcribes them first
python evals/run.py voice      transcribes your own recordings in recordings/, named as in voice_plan.json
python evals/run.py languages          the doctor's lines interpreted into Dadi's other languages
python evals/run.py tuning_additions   invented facts, used to choose the thresholds
python evals/run.py additions          a second set, also used for tuning since 28 Dec
python evals/run.py fresh_additions    harder ones, hidden mid-sentence, never used for tuning
"""

import asyncio
import base64
import json
import statistics
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app import judge as judge_module, sarvam  # noqa: E402
from app.config import sarvam_api_key  # noqa: E402

SCENES = ROOT / "backend" / "app" / "scenes"
RESULTS = Path(__file__).parent / "results"
RECORDINGS = ROOT / "recordings"
SPLITS = ("tuning", "held_out", "audio", "voice", "languages", "tuning_additions", "additions", "fresh_additions")
LOST = ("changed", "missing")
AUDIO_NOTE = "Synthetic Bulbul speech. It is cleaner than a real person, so real recordings will do worse."
# A case makes up to five requests. Prism started returning 429 at about 110 requests/min on this account.
SECONDS_BETWEEN_CASES = 2


def load_turns() -> dict:
    scenes = (json.loads(p.read_text(encoding="utf-8")) for p in SCENES.glob("*.json"))
    return {(s["id"], t["id"]): t for s in scenes for t in s["turns"]}


async def speak_and_transcribe(client: httpx.AsyncClient, text: str, lang: str) -> str:
    headers = {"api-subscription-key": sarvam_api_key()}
    speech = await client.post(
        "https://api.sarvam.ai/text-to-speech",
        headers=headers,
        json={"text": text, "language_code": lang, "model": "bulbul:v3", "speaker": "priya"},
        timeout=30,
    )
    speech.raise_for_status()
    audio = base64.b64decode(speech.json()["audios"][0])
    heard = await client.post(
        "https://api.sarvam.ai/speech-to-text",
        headers=headers,
        files={"file": ("speech.wav", audio, "audio/wav")},
        data={"model": "saaras:v4", "mode": "codemix", "language_code": lang},
        timeout=30,
    )
    heard.raise_for_status()
    return heard.json()["transcript"]


def recording_for(case: dict) -> Path | None:
    return next(iter(sorted(RECORDINGS.glob(f"{case['id']}.*"))), None)


async def transcribe_recording(path: Path) -> str:
    async with sarvam.new_client() as client:
        return await sarvam.speech_to_text(client, path.read_bytes(), "hi-IN")


async def run_case(client: httpx.AsyncClient, case: dict, turn: dict, split: str) -> dict:
    source_lang, answer_lang = ("hi-IN", "en-IN") if turn["speaker"] == "dadi" else ("en-IN", "hi-IN")
    if split == "voice":
        transcript = await transcribe_recording(recording_for(case))
        print(f"{case['id']}: {transcript}")
    elif split == "audio":
        transcript = await speak_and_transcribe(client, case["transcript"], answer_lang)
    else:
        transcript = case["transcript"]

    started = time.perf_counter()
    result = await judge_module.judge(turn["text"][source_lang], turn["units"], transcript, client=client)
    seconds = time.perf_counter() - started

    judged = {u["id"]: u for u in result["units"]}
    return {
        "id": case["id"],
        **({"lang": case["lang"]} if "lang" in case else {}),
        "transcript": transcript,
        "seconds": round(seconds, 2),
        "units": [
            {
                "id": u["id"],
                "fact": u["fact"],
                "expected": case["errors"].get(u["id"], "intact"),
                "status": judged[u["id"]]["status"],
                "confidence": judged[u["id"]]["confidence"],
            }
            for u in turn["units"]
        ],
        "planted_addition": case["planted_addition"],
        "additions": result["additions"],
    }


def summarise(cases: list[dict]) -> dict:
    units = [u for c in cases for u in c["units"]]
    errors = [u for u in units if u["expected"] != "intact"]
    correct = [u for u in units if u["expected"] == "intact"]
    seconds = sorted(c["seconds"] for c in cases)
    planted = [c for c in cases if c["planted_addition"]]
    return {
        "cases": len(cases),
        "facts": len(units),
        "planted_errors": len(errors),
        "errors_caught": sum(u["status"] in LOST for u in errors),
        "errors_right_kind": sum(u["status"] == u["expected"] for u in errors),
        "errors_unclear": sum(u["status"] == "unclear" for u in errors),
        "errors_called_intact": sum(u["status"] == "intact" for u in errors),
        "correct_facts": len(correct),
        "correct_wrongly_flagged": sum(u["status"] in LOST for u in correct),
        "correct_unclear": sum(u["status"] == "unclear" for u in correct),
        "cases_with_planted_addition": len(planted),
        "planted_cases_with_any_addition_reported": sum(bool(c["additions"]) for c in planted),
        "clean_cases_with_an_addition_reported": sum(
            bool(c["additions"]) for c in cases if not c["planted_addition"]
        ),
        "seconds_median": statistics.median(seconds),
        "seconds_max": seconds[-1],
        "cases_within_6s": sum(s <= 6 for s in seconds),
    }


def print_report(summary: dict, cases: list[dict]) -> None:
    s = summary
    print(f"\n{s['cases']} cases, {s['facts']} facts")
    print(f"Errors caught:         {s['errors_caught']}/{s['planted_errors']} ({s['errors_caught'] / (s['planted_errors'] or 1):.1%})"
          f"  right kind {s['errors_right_kind']}, unclear {s['errors_unclear']}, called intact {s['errors_called_intact']}")
    print(f"Correct facts flagged: {s['correct_wrongly_flagged']}/{s['correct_facts']} ({s['correct_wrongly_flagged'] / s['correct_facts']:.1%})"
          f"  unclear {s['correct_unclear']}")
    print(f"Additions:             reported in {s['planted_cases_with_any_addition_reported']}/{s['cases_with_planted_addition']} planted cases,"
          f" and in {s['clean_cases_with_an_addition_reported']} clean cases")
    print(f"Judging time:          median {s['seconds_median']:.2f}s, max {s['seconds_max']:.2f}s, within 6s {s['cases_within_6s']}/{s['cases']}")

    print("\nDisagreements:")
    for case in cases:
        for u in case["units"]:
            right = u["status"] == "intact" if u["expected"] == "intact" else u["status"] in LOST
            if not right:
                print(f"  {case['id']}/{u['id']}: expected {u['expected']}, got {u['status']} {u['confidence']}")
        if case["additions"] or case["planted_addition"]:
            print(f"  {case['id']} additions: {case['additions']} (planted: {case['planted_addition']})")


async def main(split: str) -> None:
    if not sarvam_api_key():
        sys.exit("SARVAM_API_KEY is not in the environment or .env")
    turns = load_turns()
    audio = split == "audio"
    source = "voice_plan.json" if split == "voice" else "cases.json"
    all_cases = json.loads((Path(__file__).parent / source).read_text(encoding="utf-8"))
    if split == "voice":
        cases = [c for c in all_cases if recording_for(c)]
        print(f"Found {len(cases)} of {len(all_cases)} recordings")
        if not cases:
            sys.exit(f"Put recordings in {RECORDINGS}")
    else:
        cases = [c for c in all_cases if (c.get("audio") if audio else c["split"] == split)]

    results = []
    async with httpx.AsyncClient() as client:
        for case in cases:
            results.append(await run_case(client, case, turns[case["scene_id"], case["turn_id"]], split))
            await asyncio.sleep(SECONDS_BETWEEN_CASES)

    summary = summarise(results)
    print_report(summary, results)
    output = {
        "split": split,
        "run_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "thresholds": {"min_intact": judge_module.MIN_INTACT, "min_lost": judge_module.MIN_LOST},
        "summary": summary,
        "cases": results,
    }
    if audio:
        output["note"] = AUDIO_NOTE
        print("\n" + AUDIO_NOTE)
    RESULTS.mkdir(exist_ok=True)
    path = RESULTS / f"{split}.json"
    path.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"\nSaved {path}")


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in SPLITS:
        sys.exit(__doc__)
    sys.stdout.reconfigure(encoding="utf-8")
    asyncio.run(main(sys.argv[1]))
