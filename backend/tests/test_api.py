import asyncio
import base64
import io
import json

import av
import httpx
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import audio, config, limits, sarvam
from app.main import app
from app.scenes import get_turn

SCENE = "missed-tablets"
KEY = "test-key-never-shown"
MP3 = b"fake mp3"
AUDIO_URL = f"/api/scenes/{SCENE}/turns/t1/audio?lang=hi-IN"


def recording(seconds: float, fmt="webm", codec="libopus") -> bytes:
    # A pipe-like target, as in MediaRecorder: nothing goes back to write the duration.
    buffer = io.BytesIO()
    options = {"live": "1"} if fmt == "webm" else {}
    with av.open(buffer, "w", format=fmt, options=options) as out:
        stream = out.add_stream(codec, rate=48000, layout="mono")
        for i in range(int(seconds * 50)):
            frame = av.AudioFrame.from_ndarray(np.zeros((1, 960), np.float32), format="fltp", layout="mono")
            frame.sample_rate = 48000
            frame.pts = i * 960
            out.mux(stream.encode(frame))
        out.mux(stream.encode(None))
    return buffer.getvalue()


class FakeSarvam:
    def __init__(self):
        self.requests = []
        self.replies = []

    async def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        await asyncio.sleep(0)
        if self.replies:
            reply = self.replies.pop(0)
            if isinstance(reply, Exception):
                raise reply
            return reply
        if request.url.path == "/text-to-speech":
            return httpx.Response(200, json={"audios": [base64.b64encode(MP3).decode()]})
        return httpx.Response(200, json={"transcript": " She stopped the गोलियाँ. "})


@pytest.fixture
def fake(monkeypatch, tmp_path):
    fake = FakeSarvam()
    monkeypatch.setenv("SARVAM_API_KEY", KEY)
    monkeypatch.setattr(config, "AUDIO_CACHE_DIR", tmp_path / "audio")
    monkeypatch.setattr(sarvam, "MAX_RETRY_WAIT", 0)
    monkeypatch.setattr(
        sarvam,
        "new_client",
        lambda: httpx.AsyncClient(base_url=sarvam.BASE_URL, transport=httpx.MockTransport(fake)),
    )
    limits._requests.clear()
    return fake


@pytest.fixture
def client(fake):
    with TestClient(app) as client:
        yield client


def post_audio(client, data, **fields):
    form = {"scene_id": SCENE, "turn_id": "t1", "lang": "hi-IN"} | fields
    return client.post("/api/transcribe", data=form, files={"audio": ("r.webm", data, "audio/webm;codecs=opus")})


def assert_error(response, status, code):
    assert response.status_code == status
    error = response.json()["error"]
    assert error["code"] == code and error["message"]
    assert KEY not in response.text


def test_health(client):
    assert client.get("/api/health").json() == {"ok": True}


def test_scene_list(client):
    body = client.get("/api/scenes").json()
    assert SCENE in [scene["id"] for scene in body["scenes"]]
    assert set(body["scenes"][0]) == {"id", "title", "summary", "turn_count"}
    assert [language["code"] for language in body["languages"]] == ["hi-IN"]


def test_scene_hides_the_text(client):
    body = client.get(f"/api/scenes/{SCENE}?lang=hi-IN").json()
    dadi, doctor = body["turns"][:2]
    assert set(dadi) == {"id", "speaker", "speak_lang", "answer_lang", "unit_count"}
    assert (dadi["speak_lang"], dadi["answer_lang"]) == ("hi-IN", "en-IN")
    assert (doctor["speak_lang"], doctor["answer_lang"]) == ("en-IN", "hi-IN")


@pytest.mark.parametrize(
    "url, status, code",
    [
        ("/api/scenes/nope", 404, "scene_not_found"),
        (f"/api/scenes/{SCENE}/turns/nope/audio", 404, "turn_not_found"),
        (f"/api/scenes/{SCENE}?lang=fr-FR", 400, "unsupported_language"),
        ("/api/nope", 404, "not_found"),
    ],
)
def test_bad_urls(client, url, status, code):
    assert_error(client.get(url), status, code)


def test_audio_is_generated_once_then_cached(client, fake):
    for _ in range(2):
        response = client.get(AUDIO_URL)
        assert response.content == MP3
        assert response.headers["content-type"] == "audio/mpeg"
    assert len(fake.requests) == 1
    body = json.loads(fake.requests[0].content)
    assert body["model"] == "bulbul:v4-flash"
    assert body["language_code"] == "hi-IN"
    assert body["text"] == get_turn(SCENE, "t1").text["hi-IN"]


def test_concurrent_audio_requests_share_one_call(fake):
    async def run():
        async with sarvam.new_client() as client:
            turn = get_turn(SCENE, "t1")
            return await asyncio.gather(*(audio.turn_audio(client, turn, "hi-IN") for _ in range(5)))

    assert asyncio.run(run()) == [MP3] * 5
    assert len(fake.requests) == 1


def test_failed_audio_is_not_cached(client, fake):
    fake.replies = [httpx.Response(500), httpx.Response(500)]
    assert_error(client.get(AUDIO_URL), 503, "speech_unavailable")
    assert client.get(AUDIO_URL).status_code == 200


@pytest.mark.parametrize("turn_id", ["t1", "t2"])
def test_transcribe(client, fake, turn_id):
    response = post_audio(client, recording(1), turn_id=turn_id)
    assert response.json() == {"transcript": "She stopped the गोलियाँ."}
    sent = fake.requests[0].content
    assert b"saaras:v4" in sent and b"codemix" in sent and b"hi-IN" in sent
    assert b"keyterms" not in sent
    assert b"codecs=opus" not in sent


def test_transcribe_accepts_mp4(client):
    assert post_audio(client, recording(1, "mp4", "aac")).status_code == 200


def test_bad_recordings_never_reach_sarvam(client, fake, monkeypatch):
    assert_error(post_audio(client, recording(31)), 413, "audio_too_long")
    assert_error(post_audio(client, b"not audio"), 415, "unsupported_audio")
    assert_error(post_audio(client, b""), 400, "empty_audio")
    assert_error(client.post("/api/transcribe", data={"lang": "hi-IN"}), 422, "invalid_request")
    monkeypatch.setattr(config, "MAX_AUDIO_BYTES", 100)
    assert_error(post_audio(client, b"x" * 20_000), 413, "audio_too_large")
    assert fake.requests == []


def test_silence_is_reported(client, fake):
    fake.replies = [httpx.Response(200, json={"transcript": ""})]
    assert_error(post_audio(client, recording(1)), 422, "no_speech")


@pytest.mark.parametrize(
    "replies, status, code, calls",
    [
        ([httpx.Response(403, text=KEY)], 503, "speech_not_configured", 1),
        ([httpx.Response(402)], 503, "speech_not_configured", 1),
        ([httpx.Response(400)], 502, "speech_rejected", 1),
        ([httpx.Response(429), httpx.Response(429)], 503, "speech_unavailable", 2),
        ([httpx.ReadTimeout("slow")], 503, "speech_unavailable", 1),
        ([httpx.Response(200, text="oops")], 503, "speech_unavailable", 1),
    ],
)
def test_sarvam_failures(client, fake, replies, status, code, calls):
    fake.replies = replies
    assert_error(post_audio(client, recording(1)), status, code)
    assert len(fake.requests) == calls


def test_one_retry_recovers(client, fake):
    fake.replies = [httpx.Response(429, headers={"retry-after": "1"})]
    assert post_audio(client, recording(1)).status_code == 200


def test_rate_limit_spares_cached_audio(client, monkeypatch):
    monkeypatch.setattr(config, "RATE_LIMIT_PER_MINUTE", 1)
    assert client.get(AUDIO_URL).status_code == 200
    assert client.get(AUDIO_URL).status_code == 200
    assert_error(client.get(AUDIO_URL.replace("t1", "t2")), 429, "rate_limited")
    assert_error(post_audio(client, recording(1)), 429, "rate_limited")


def test_forwarded_header_is_only_trusted_behind_a_proxy(client, monkeypatch):
    monkeypatch.setattr(config, "RATE_LIMIT_PER_MINUTE", 1)
    data = recording(1)

    def post_as(ip):
        client.headers["x-forwarded-for"] = ip
        return post_audio(client, data).status_code

    assert [post_as("1.1.1.1"), post_as("2.2.2.2")] == [200, 429]
    monkeypatch.setattr(config, "PROXY_HOPS", 1)
    assert [post_as("1.1.1.1"), post_as("2.2.2.2"), post_as("9.9.9.9, 2.2.2.2")] == [200, 200, 429]
