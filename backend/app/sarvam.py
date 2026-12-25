import asyncio
import base64
import binascii

import httpx

from . import config
from .limits import count_paid_call

BASE_URL = "https://api.sarvam.ai"
RETRYABLE = {429, 500, 502, 503, 504}
MAX_RETRY_WAIT = 3.0


class SarvamError(Exception):
    """Messages never include the key, the request or the response body."""


class SarvamAuthError(SarvamError):
    pass


class SarvamQuotaError(SarvamError):
    pass


class SarvamRejectedError(SarvamError):
    """Sarvam refused this particular input."""


class SarvamUnavailableError(SarvamError):
    """Timeout, network failure, throttling or a server error."""


def new_client(transport: httpx.AsyncBaseTransport | None = None) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        base_url=BASE_URL,
        timeout=httpx.Timeout(30, connect=5),
        event_hooks={"request": [count_paid_call]},
        transport=transport,
    )


def _retry_wait(response: httpx.Response) -> float:
    try:
        return min(max(float(response.headers["retry-after"]), 0), MAX_RETRY_WAIT)
    except (KeyError, ValueError):
        return 0.5


async def _post(client: httpx.AsyncClient, path: str, **kwargs) -> dict:
    key = config.sarvam_api_key()
    if not key:
        raise SarvamAuthError("SARVAM_API_KEY is not set")
    headers = {"api-subscription-key": key}

    try:
        response = await client.post(path, headers=headers, **kwargs)
        if response.status_code in RETRYABLE:
            await asyncio.sleep(_retry_wait(response))
            response = await client.post(path, headers=headers, **kwargs)
    except httpx.HTTPError as e:
        raise SarvamUnavailableError(f"{path}: {type(e).__name__}") from e

    status = response.status_code
    detail = f"{path}: HTTP {status}"
    if status in (401, 403):
        raise SarvamAuthError(detail)
    if status == 402:
        raise SarvamQuotaError(detail)
    if status in RETRYABLE:
        raise SarvamUnavailableError(detail)
    if not response.is_success:
        raise SarvamRejectedError(detail)
    try:
        return response.json()
    except ValueError as e:
        raise SarvamUnavailableError(f"{path}: response was not JSON") from e


async def speech_to_text(client: httpx.AsyncClient, audio: bytes, language_code: str) -> str:
    # codemix keeps mixed speech as spoken, with each language in its own script.
    # No keyterms: biasing towards the right answer could hide a real mistake.
    result = await _post(
        client,
        "/speech-to-text",
        # Sarvam detects the format, but rejects browser types like "audio/webm;codecs=opus".
        files={"file": ("recording", audio, "application/octet-stream")},
        data={"model": "saaras:v4", "mode": "codemix", "language_code": language_code},
    )
    if not isinstance(result.get("transcript"), str):
        raise SarvamUnavailableError("/speech-to-text: no transcript in response")
    return result["transcript"].strip()


async def text_to_speech(
    client: httpx.AsyncClient, text: str, language_code: str, speaker: str, pace: float, pitch: float
) -> bytes:
    result = await _post(
        client,
        "/text-to-speech",
        json={
            "model": "bulbul:v4-flash",
            "text": text,
            "language_code": language_code,
            "speaker": speaker,
            "pace": pace,
            "pitch": pitch,
            "enable_preprocessing": True,
            "output_audio_codec": "mp3",
        },
    )
    try:
        audio = base64.b64decode(result["audios"][0], validate=True)
    except (KeyError, IndexError, TypeError, binascii.Error) as e:
        raise SarvamUnavailableError("/text-to-speech: no audio in response") from e
    if not audio:
        raise SarvamUnavailableError("/text-to-speech: empty audio")
    return audio


async def translate(
    client: httpx.AsyncClient, text: str, source: str, target: str, mode: str, speaker_gender: str
) -> str:
    result = await _post(
        client,
        "/translate",
        json={
            "model": "mayura:v1",
            "input": text,
            "source_language_code": source,
            "target_language_code": target,
            "mode": mode,
            "speaker_gender": speaker_gender,
        },
    )
    translated = result.get("translated_text")
    if not isinstance(translated, str) or not translated.strip():
        raise SarvamUnavailableError("/translate: no text in response")
    return translated.strip()


async def chat(client: httpx.AsyncClient, system: str, user: str) -> str:
    result = await _post(
        client,
        "/v2/chat/completions",
        json={
            # Plain sarvam-105b kept reasoning here even with reasoning_effort null, and returned no reply.
            "model": "sarvam-105b-conversations",
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "temperature": 0.3,
            "max_tokens": 200,
        },
        timeout=12,
    )
    try:
        answer = result["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError, TypeError, AttributeError) as e:
        raise SarvamUnavailableError("/v2/chat/completions: no answer in response") from e
    if not answer:
        raise SarvamUnavailableError("/v2/chat/completions: empty answer")
    return answer
