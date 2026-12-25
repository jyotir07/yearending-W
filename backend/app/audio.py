import hashlib
import io
import json
from pathlib import Path

import av
import httpx

from . import config, sarvam
from .cache import cached
from .errors import ApiError
from .scenes import Turn
from .translation import saved_text, turn_text

# The catalogue has no voice labelled elderly, so Dadi is a warm voice, slowed and lowered.
DADI_SPEAKERS = {
    "hi-IN": "roopa_hi_companion",
    "kn-IN": "chaitra_kn_conversation",
    "ta-IN": "nila_ta_customer",
    "te-IN": "sravani_te_companion",
    "bn-IN": "roopa_bn_conversational",
    "mr-IN": "ishita_mr_conversational",
}
DOCTOR_VOICE = {"speaker": "shubh_hi_customer", "pace": 1.0, "pitch": 0.0}


def voice(speaker: str, lang: str) -> dict:
    if speaker == "doctor":
        return DOCTOR_VOICE
    return {"speaker": DADI_SPEAKERS[lang], "pace": 0.85, "pitch": -0.15}


def _cache_path(text: str, lang: str, speaker: str) -> Path:
    # Keyed by content, so editing a line or a voice never serves stale audio.
    key = json.dumps([text, lang, voice(speaker, lang)], sort_keys=True)
    return config.AUDIO_CACHE_DIR / f"{hashlib.sha256(key.encode()).hexdigest()}.mp3"


def is_saved(turn: Turn, lang: str) -> bool:
    speak_lang = turn.speak_lang(lang)
    text = saved_text(turn, speak_lang)
    return text is not None and _cache_path(text, speak_lang, turn.speaker).exists()


async def turn_audio(client: httpx.AsyncClient, turn: Turn, lang: str) -> bytes:
    speak_lang = turn.speak_lang(lang)
    text = await turn_text(client, turn, speak_lang)
    return await cached(
        _cache_path(text, speak_lang, turn.speaker), lambda: speak(client, text, speak_lang, turn.speaker)
    )


async def speak(client: httpx.AsyncClient, text: str, lang: str, speaker: str) -> bytes:
    return await sarvam.text_to_speech(client, text, lang, **voice(speaker, lang))


def check_recording(data: bytes) -> None:
    if not data:
        raise ApiError(400, "empty_audio", "That recording was empty. Please try again.")
    if len(data) > config.MAX_AUDIO_BYTES:
        raise ApiError(413, "audio_too_large", "That recording is too large. Keep it under 30 seconds.")
    try:
        seconds = _duration(data)
    except (av.FFmpegError, IndexError) as e:
        raise ApiError(415, "unsupported_audio", "We could not read that recording. Please try again.") from e
    if seconds > config.MAX_AUDIO_SECONDS:
        raise ApiError(413, "audio_too_long", "Please keep your recording under 30 seconds.")


def _duration(data: bytes) -> float:
    # Browser WebM has no duration in its header, so measure the packets.
    with av.open(io.BytesIO(data)) as container:
        stream = container.streams.audio[0]
        start = end = None
        for packet in container.demux(stream):
            if packet.pts is None:
                continue
            start = packet.pts if start is None else min(start, packet.pts)
            end = max(end or 0, packet.pts + (packet.duration or 0))
        if start is None:
            raise IndexError("no audio packets")
        return float((end - start) * stream.time_base)
