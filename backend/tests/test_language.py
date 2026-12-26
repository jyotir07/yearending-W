import json

import pytest

from app import config
from app.errors import ApiError
from app.language import check_answer_language
from app.scenes import LANGUAGES, all_scenes, get_turn
from test_api import assert_error, client, fake  # noqa: F401

EVALS = config.REPO_ROOT / "evals"
TURNS = [(scene.id, turn) for scene in all_scenes().values() for turn in scene.turns]


def real_answers():
    for case in json.loads((EVALS / "cases.json").read_text(encoding="utf-8")):
        turn = get_turn(case["scene_id"], case["turn_id"])
        yield pytest.param(turn, case.get("lang", "hi-IN"), case["transcript"], id=case["id"])
    for case in json.loads((EVALS / "results" / "voice.json").read_text(encoding="utf-8"))["cases"]:
        scene_id, turn_id = case["id"].rsplit("-", 1)
        yield pytest.param(get_turn(scene_id, turn_id), "hi-IN", case["transcript"], id=f"voice-{case['id']}")


@pytest.mark.parametrize("route", ["judge", "reply"])
@pytest.mark.parametrize("language", LANGUAGES, ids=lambda language: language["code"])
@pytest.mark.parametrize("scene_id, turn", TURNS, ids=[f"{scene_id}-{turn.id}" for scene_id, turn in TURNS])
def test_repeating_the_line_is_blocked_before_any_paid_call(client, fake, scene_id, turn, language, route):  # noqa: F811
    lang = language["code"]
    body = {"scene_id": scene_id, "turn_id": turn.id, "lang": lang, "transcript": turn.text[turn.speak_lang(lang)]}
    response = client.post(f"/api/{route}", json=body)
    assert_error(response, 422, "wrong_language")
    assert language["name"] in response.json()["error"]["message"]
    assert fake.requests == []


@pytest.mark.parametrize("turn, lang, transcript", list(real_answers()))
def test_real_answers_are_accepted(turn, lang, transcript):
    check_answer_language(transcript, turn.answer_lang(lang), lang)


@pytest.mark.parametrize(
    "transcript, answer_lang",
    [
        ("Take it after breakfast", "hi-IN"),
        ("गोलियाँ फिर शुरू करो", "en-IN"),
        ("ten days no tablets", "en-IN"),
        ("Stopped BP tablets, cost too much, dizzy every morning, ten days", "en-IN"),
        ("", "en-IN"),
    ],
)
def test_short_answers_are_accepted(transcript, answer_lang):
    check_answer_language(transcript, answer_lang, "hi-IN")


def test_curly_apostrophes_count_as_english():
    with pytest.raises(ApiError):
        check_answer_language("Don’t stop medicine, don’t skip breakfast", "hi-IN", "hi-IN")
