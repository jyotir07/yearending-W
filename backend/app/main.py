import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, Form, Request, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException

from . import config, sarvam
from .audio import cache_path, check_recording, turn_audio
from .errors import ApiError
from .limits import check_rate_limit
from .scenes import LANGUAGES, all_scenes, check_language, get_scene, get_turn

logger = logging.getLogger("uvicorn.error")

FORM_OVERHEAD_BYTES = 10_000


@asynccontextmanager
async def lifespan(app: FastAPI):
    all_scenes()
    async with sarvam.new_client() as client:
        app.state.sarvam = client
        yield


app = FastAPI(title="Dubhashi", lifespan=lifespan)


def error_response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message": message}}, status_code=status)


@app.middleware("http")
async def guard_uploads(request: Request, call_next):
    # Runs before the body is read, so oversized or throttled uploads are never buffered.
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isdecimal():
            return error_response(411, "length_required", "That upload could not be read. Please try again.")
        if int(length) > config.MAX_AUDIO_BYTES + FORM_OVERHEAD_BYTES:
            return error_response(
                413, "audio_too_large", "That recording is too large. Keep it under 30 seconds."
            )
        try:
            check_rate_limit(request)
        except ApiError as e:
            return error_response(e.status, e.code, e.message)
    return await call_next(request)


@app.exception_handler(ApiError)
async def on_api_error(request: Request, e: ApiError):
    return error_response(e.status, e.code, e.message)


@app.exception_handler(sarvam.SarvamError)
async def on_sarvam_error(request: Request, e: sarvam.SarvamError):
    logger.error("Sarvam call failed: %s: %s", type(e).__name__, e)
    if isinstance(e, sarvam.SarvamUnavailableError):
        return error_response(503, "speech_unavailable", "The speech service is busy. Please try again.")
    if isinstance(e, sarvam.SarvamRejectedError):
        return error_response(502, "speech_rejected", "The speech service could not handle that. Please try again.")
    return error_response(503, "speech_not_configured", "Speech is not available right now.")


@app.exception_handler(RequestValidationError)
async def on_validation_error(request: Request, e: RequestValidationError):
    return error_response(422, "invalid_request", "Something was missing from that request.")


@app.exception_handler(HTTPException)
async def on_http_error(request: Request, e: HTTPException):
    if e.status_code == 404:
        return error_response(404, "not_found", "We could not find that.")
    return error_response(e.status_code, "bad_request", "That request could not be handled.")


@app.exception_handler(Exception)
async def on_unexpected_error(request: Request, e: Exception):
    return error_response(500, "server_error", "Something went wrong on our side. Please try again.")


@app.get("/api/health")
async def health():
    return {"ok": True}


@app.get("/api/scenes")
async def list_scenes():
    return {
        "scenes": [
            {"id": s.id, "title": s.title, "summary": s.summary, "turn_count": len(s.turns)}
            for s in all_scenes().values()
        ],
        "languages": LANGUAGES,
    }


@app.get("/api/scenes/{scene_id}")
async def read_scene(scene_id: str, lang: str = "hi-IN"):
    check_language(lang)
    scene = get_scene(scene_id)
    return {
        "id": scene.id,
        "title": scene.title,
        "turns": [
            {
                "id": turn.id,
                "speaker": turn.speaker,
                "speak_lang": turn.speak_lang(lang),
                "answer_lang": turn.answer_lang(lang),
                "unit_count": len(turn.units),
            }
            for turn in scene.turns
        ],
    }


@app.get("/api/scenes/{scene_id}/turns/{turn_id}/audio")
async def read_turn_audio(request: Request, scene_id: str, turn_id: str, lang: str = "hi-IN"):
    check_language(lang)
    turn = get_turn(scene_id, turn_id)
    if not cache_path(turn, lang).exists():
        check_rate_limit(request)
    audio = await turn_audio(request.app.state.sarvam, turn, lang)
    return Response(audio, media_type="audio/mpeg")


@app.post("/api/transcribe")
async def transcribe(
    request: Request,
    audio: UploadFile = File(),
    scene_id: str = Form(),
    turn_id: str = Form(),
    lang: str = Form(),
):
    check_language(lang)
    get_turn(scene_id, turn_id)
    data = await audio.read()
    await run_in_threadpool(check_recording, data)
    # Always Dadi's language, even for English answers: en-IN romanises any Hindi mixed in.
    transcript = await sarvam.speech_to_text(request.app.state.sarvam, data, lang)
    if not transcript:
        raise ApiError(422, "no_speech", "We could not hear any words. Please try again.")
    return {"transcript": transcript}
