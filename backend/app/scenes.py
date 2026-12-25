import json
from functools import lru_cache
from typing import Literal

from pydantic import BaseModel

from . import config
from .errors import ApiError

DOCTOR_LANG = "en-IN"
LANGUAGES = [
    {"code": "hi-IN", "name": "Hindi", "native_name": "हिन्दी", "reviewed": True},
    {"code": "kn-IN", "name": "Kannada", "native_name": "ಕನ್ನಡ", "reviewed": False},
    {"code": "ta-IN", "name": "Tamil", "native_name": "தமிழ்", "reviewed": False},
    {"code": "te-IN", "name": "Telugu", "native_name": "తెలుగు", "reviewed": False},
    {"code": "bn-IN", "name": "Bengali", "native_name": "বাংলা", "reviewed": False},
    {"code": "mr-IN", "name": "Marathi", "native_name": "मराठी", "reviewed": False},
]


class Unit(BaseModel):
    id: str
    fact: str
    label: str
    category: Literal["number", "negation", "timing", "condition", "sensitive", "detail"]


class Turn(BaseModel):
    id: str
    speaker: Literal["dadi", "doctor"]
    text: dict[str, str]
    units: list[Unit]

    def speak_lang(self, lang: str) -> str:
        return lang if self.speaker == "dadi" else DOCTOR_LANG

    def answer_lang(self, lang: str) -> str:
        return DOCTOR_LANG if self.speaker == "dadi" else lang


class Scene(BaseModel):
    id: str
    title: str
    summary: str
    turns: list[Turn]


@lru_cache
def all_scenes() -> dict[str, Scene]:
    scenes = [
        Scene.model_validate(json.loads(path.read_text(encoding="utf-8")))
        for path in sorted(config.SCENES_DIR.glob("*.json"))
    ]
    return {scene.id: scene for scene in scenes}


def get_scene(scene_id: str) -> Scene:
    if scene := all_scenes().get(scene_id):
        return scene
    raise ApiError(404, "scene_not_found", "We could not find that scene.")


def get_turn(scene_id: str, turn_id: str) -> Turn:
    for turn in get_scene(scene_id).turns:
        if turn.id == turn_id:
            return turn
    raise ApiError(404, "turn_not_found", "We could not find that part of the scene.")


def check_language(lang: str) -> None:
    if lang not in {language["code"] for language in LANGUAGES}:
        raise ApiError(400, "unsupported_language", "Dadi does not speak that language yet.")
