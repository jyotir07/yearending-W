import asyncio
import json
import logging

import httpx

from .config import sarvam_api_key

logger = logging.getLogger(__name__)

BASE_URL = "https://api.sarvam.ai/v2"
REQUEST_TIMEOUT = 10.0
ADDITIONS_BUDGET = 5.0
RETRY_DELAY = 0.5

# Tuned on the tuning split in evals/. Anything between the two is "unclear".
MIN_INTACT = 0.6
MIN_LOST = 0.75
MIN_SAID = 0.8
MIN_UNRELATED = 0.25

# The original is left out of this question on purpose. When Prism sees it, it credits the
# interpreter with facts that only the original contains.
UNIT_QUESTION = (
    "`interpretation` is a transcript of a family member interpreting between a patient and a doctor, "
    "mixing Hindi and English, with possible spelling mistakes. The listener hears only this. "
    "What does the listener learn about this fact? Fact: {fact}."
)
UNIT_CRITERIA = {
    "intact": "The listener learns this fact correctly, in any wording, language or spelling",
    "changed": "The listener hears something different about this: another number, time, side or person, "
    "a lost or added 'not', or the opposite instruction",
    "missing": "The listener is not told this at all",
}

CLAIMS_PROMPT = """You check a family member who interprets between a patient and a doctor.
You get the original speech and their interpretation, which may mix Hindi and English and contain transcription mistakes.

Go through the interpretation and list every separate claim or instruction in it as a short English phrase. Give each one a verdict:
- "same": the original says or clearly implies it, however loosely it is reworded
- "altered": the original talks about the same thing, but the detail is different, vaguer or reversed
- "new": it is about something the original never mentions at all, such as an extra symptom, medicine, food, action or promise
- "filler": greetings, thanks, politeness, reassurance, naming who is being spoken to, or phrases like "the doctor says"

Use "new" only when you are sure nothing in the original is about that thing."""

CLAIMS_SCHEMA = {
    "type": "object",
    "properties": {
        "claims": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "claim": {"type": "string"},
                    "verdict": {"type": "string", "enum": ["same", "altered", "new", "filler"]},
                },
                "required": ["claim", "verdict"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["claims"],
    "additionalProperties": False,
}

BAD_RESPONSE = (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError, AttributeError)


class JudgeError(Exception):
    """Prism could not judge the turn, so there is no result to show."""


async def judge(
    source_text: str,
    units: list[dict],
    transcript: str,
    *,
    client: httpx.AsyncClient | None = None,
) -> dict:
    # Silence usually means the recording failed, which is not evidence that facts were dropped.
    if not transcript.strip():
        return {
            "units": [{"id": u["id"], "status": "unclear", "confidence": 0.0} for u in units],
            "additions": [],
        }
    if not sarvam_api_key():
        raise JudgeError("SARVAM_API_KEY is not set")
    if client is None:
        async with httpx.AsyncClient() as own_client:
            return await judge(source_text, units, transcript, client=own_client)

    judged, additions = await asyncio.gather(
        _judge_units(client, units, transcript),
        _find_additions(client, source_text, units, transcript),
    )
    return {"units": judged, "additions": additions}


async def _judge_units(client: httpx.AsyncClient, units: list[dict], transcript: str) -> list[dict]:
    questions = {
        u["id"]: {
            "type": "choice",
            "instructions": UNIT_QUESTION.format(fact=u["fact"]),
            "criteria": UNIT_CRITERIA,
        }
        for u in units
    }
    try:
        answers = await _ask_prism(client, {"interpretation": transcript}, questions)
        return [{"id": u["id"], **_decide(answers.get(u["id"]))} for u in units]
    except BAD_RESPONSE as exc:
        raise JudgeError(f"Prism request failed: {_describe(exc)}") from exc


def _decide(answer: dict | None) -> dict:
    probabilities = (answer or {}).get("probabilities") or {}
    intact = probabilities.get("intact", 0.0)
    changed = probabilities.get("changed", 0.0)
    missing = probabilities.get("missing", 0.0)
    lost = changed + missing

    if intact >= MIN_INTACT:
        status, confidence = "intact", intact
    elif lost >= MIN_LOST:
        status, confidence = ("changed" if changed >= missing else "missing"), lost
    else:
        status, confidence = "unclear", max(intact, lost)
    return {"status": status, "confidence": round(confidence, 4)}


async def _find_additions(
    client: httpx.AsyncClient, source_text: str, units: list[dict], transcript: str
) -> list[str]:
    try:
        async with asyncio.timeout(ADDITIONS_BUDGET):
            candidates = await _list_new_claims(client, source_text, transcript)
            if not candidates:
                return []
            return await _confirm_additions(client, source_text, units, transcript, candidates)
    except (*BAD_RESPONSE, TimeoutError) as exc:
        logger.warning("Additions check failed, continuing without it: %s", _describe(exc))
        return []


async def _list_new_claims(client: httpx.AsyncClient, source_text: str, transcript: str) -> list[str]:
    body = {
        # Plain sarvam-105b sometimes fills the answer with "..." until it hits max_tokens.
        "model": "sarvam-105b-conversations",
        "messages": [
            {"role": "system", "content": CLAIMS_PROMPT},
            {"role": "user", "content": f"Original:\n{source_text}\n\nInterpretation:\n{transcript}"},
        ],
        "temperature": 0,
        "reasoning_effort": None,
        "max_tokens": 700,
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": "claims", "strict": True, "schema": CLAIMS_SCHEMA},
        },
    }
    data = await _post(client, "/chat/completions", body)
    claims = json.loads(data["choices"][0]["message"]["content"])["claims"]
    return [c["claim"].strip() for c in claims if c["verdict"] == "new" and c["claim"].strip()]


async def _confirm_additions(
    client: httpx.AsyncClient, source_text: str, units: list[dict], transcript: str, candidates: list[str]
) -> list[str]:
    """105B sometimes lists claims the user never made, or altered facts, so Prism double-checks both."""
    subjects = {u["id"]: u["fact"] for u in units}
    subjects["none"] = "None of it: the original never brings up this subject"
    said, about = await asyncio.gather(
        _ask_prism(
            client,
            {"interpretation": transcript},
            {
                str(i): {
                    "type": "noul",
                    "instructions": "`interpretation` mixes Hindi and English. "
                    f'Does it actually say this, in any wording: "{claim}"?',
                }
                for i, claim in enumerate(candidates)
            },
        ),
        _ask_prism(
            client,
            {"original": source_text},
            {
                str(i): {
                    "type": "choice",
                    "instructions": f'An interpreter said: "{claim}". Which part of the original is this about, '
                    "even if it gets the details wrong or says the opposite?",
                    "criteria": subjects,
                }
                for i, claim in enumerate(candidates)
            },
        ),
    )
    return [
        claim
        for i, claim in enumerate(candidates)
        if said[str(i)]["noul"] >= MIN_SAID and about[str(i)]["probabilities"]["none"] >= MIN_UNRELATED
    ]


async def _ask_prism(client: httpx.AsyncClient, state: dict, questions: dict) -> dict:
    body = {"model": "sarvam-prism", "state": state, "questions": questions}
    return (await _post(client, "/systemone", body))["answers"]


async def _post(client: httpx.AsyncClient, path: str, body: dict) -> dict:
    headers = {"api-subscription-key": sarvam_api_key()}
    for attempt in range(2):
        response = await client.post(BASE_URL + path, json=body, headers=headers, timeout=REQUEST_TIMEOUT)
        retryable = response.status_code == 429 or response.status_code >= 500
        if not retryable or attempt == 1:
            break
        await asyncio.sleep(RETRY_DELAY)
    response.raise_for_status()
    return response.json()


def _describe(exc: Exception) -> str:
    if isinstance(exc, httpx.HTTPStatusError):
        return f"HTTP {exc.response.status_code}"
    return type(exc).__name__
