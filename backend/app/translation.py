import hashlib
import json
from pathlib import Path

import httpx

from . import config, sarvam
from .cache import cached
from .scenes import DOCTOR_LANG, Turn

# Only model answers for the doctor's lines are translated. Dadi's lines are written into the scenes,
# because a mistranslated fact would mark an accurate interpreter wrong.
STYLE = {"mode": "modern-colloquial", "speaker_gender": "Male"}


def _cache_path(turn: Turn, lang: str) -> Path:
    key = json.dumps([turn.text[DOCTOR_LANG], lang, STYLE], sort_keys=True)
    return config.TRANSLATION_CACHE_DIR / f"{hashlib.sha256(key.encode()).hexdigest()}.txt"


def saved_text(turn: Turn, lang: str) -> str | None:
    if lang in turn.text:
        return turn.text[lang]
    path = _cache_path(turn, lang)
    return path.read_text(encoding="utf-8") if path.exists() else None


async def turn_text(client: httpx.AsyncClient, turn: Turn, lang: str) -> str:
    if text := saved_text(turn, lang):
        return text

    async def generate() -> bytes:
        # From English, not Hindi: from Hindi, Mayura turned "I stopped the tablets" into "we shut it down".
        text = await sarvam.translate(client, turn.text[DOCTOR_LANG], DOCTOR_LANG, lang, **STYLE)
        return text.encode()

    return (await cached(_cache_path(turn, lang), generate)).decode()
