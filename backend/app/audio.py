import asyncio
import hashlib
import io
import json
import os
from pathlib import Path

import av
import httpx

from . import config, sarvam
from .errors import ApiError
from .scenes import Turn

# The catalogue has no voice labelled elderly, so Dadi is a warm voice, slowed and lowered.
VOICES = {
    "dadi": {"speaker": "roopa_hi_companion", "pace": 0.85, "pitch": -0.15},
    "doctor": {"speaker": "shubh_hi_customer", "pace": 1.0, "pitch": 0.0},
}

_in_progress: dict[Path, asyncio.Task[bytes]] = {}


def cache_path(turn: Turn, lang: str) -> Path:
    # Keyed by content, so editing a line or a voice never serves stale audio.
    speak_lang = turn.speak_lang(lang)
    key = json.dumps([turn.text[speak_lang], speak_lang, VOICES[turn.speaker]], sort_keys=True)
    return config.AUDIO_CACHE_DIR / f"{hashlib.sha256(key.encode()).hexdigest()}.mp3"


async def turn_audio(client: httpx.AsyncClient, turn: Turn, lang: str) -> bytes:
    path = cache_path(turn, lang)
    if path.exists():
        return path.read_bytes()
    task = _in_progress.get(path)
    if task is None:
        task = asyncio.create_task(_generate(client, turn, lang, path))
        _in_progress[path] = task
        task.add_done_callback(lambda _: _in_progress.pop(path, None))
    # Shielded so one listener disconnecting does not cancel it for the others.
    return await asyncio.shield(task)


async def _generate(client: httpx.AsyncClient, turn: Turn, lang: str, path: Path) -> bytes:
    speak_lang = turn.speak_lang(lang)
    audio = await sarvam.text_to_speech(client, turn.text[speak_lang], speak_lang, **VOICES[turn.speaker])
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_suffix(".part")
    partial.write_bytes(audio)
    os.replace(partial, path)
    return audio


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
