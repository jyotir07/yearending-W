import asyncio
import json
import logging

import httpx
import pytest

from app import judge as judge_module
from app.judge import JudgeError, judge

UNITS = [
    {"id": "u1", "fact": "She stopped the tablets", "label": "Stopped", "category": "detail"},
    {"id": "u2", "fact": "She must not take two", "label": "Not two", "category": "negation"},
]


@pytest.fixture(autouse=True)
def fast_and_keyed(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    monkeypatch.setattr(judge_module, "RETRY_DELAY", 0)


def probabilities(intact, changed, missing):
    return {
        "type": "choice",
        "choice": "intact",
        "confidence": 0.5,
        "probabilities": {"intact": intact, "changed": changed, "missing": missing},
    }


GOOD_ANSWERS = {"u1": probabilities(0.95, 0.03, 0.02), "u2": probabilities(0.02, 0.9, 0.08)}


class FakeSarvam:
    def __init__(self, unit_answers=GOOD_ANSWERS, claims=(), said=0.95, remark=0.1, absent=0.9, prism=None, chat=None):
        self.unit_answers = unit_answers
        self.claims = claims
        self.said = said
        self.remark = remark
        self.absent = absent
        self.prism = list(prism or [])
        self.chat = list(chat or [])
        self.requests = []

    def __call__(self, request):
        body = json.loads(request.content)
        self.requests.append((request, body))
        if request.url.path == "/v2/chat/completions":
            if self.chat:
                return self.chat.pop(0)
            claims = [{"claim": c, "verdict": v} for c, v in self.claims]
            return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps({"claims": claims})}}]})
        if self.prism:
            return self.prism.pop(0)
        if set(body["questions"]) == {u["id"] for u in UNITS}:
            return httpx.Response(200, json={"answers": self.unit_answers})
        if "original" in body["state"]:
            answer = {"type": "choice", "probabilities": {"absent": self.absent}}
        elif "setting" in body["state"]:
            answer = {"type": "noul", "noul": self.remark}
        else:
            answer = {"type": "noul", "noul": self.said}
        return httpx.Response(200, json={"answers": {q: answer for q in body["questions"]}})

    def count(self, path):
        return sum(request.url.path == path for request, _ in self.requests)


def run(fake, transcript="she stopped the tablets"):
    async def go():
        async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as client:
            return await judge("original text", UNITS, transcript, client=client)

    return asyncio.run(go())


def test_returns_one_result_per_unit_in_order():
    fake = FakeSarvam()
    assert run(fake) == {
        "units": [
            {"id": "u1", "status": "intact", "confidence": 0.95},
            {"id": "u2", "status": "changed", "confidence": 0.98},
        ],
        "additions": [],
    }
    assert all(r.headers["api-subscription-key"] == "test-key" for r, _ in fake.requests)


def test_original_is_not_shown_when_judging_facts():
    fake = FakeSarvam()
    run(fake)
    unit_request = next(b for r, b in fake.requests if r.url.path == "/v2/systemone")
    assert unit_request["state"] == {"interpretation": "she stopped the tablets"}


@pytest.mark.parametrize(
    "probs, status",
    [
        ((0.60, 0.30, 0.10), "intact"),
        ((0.59, 0.31, 0.10), "unclear"),
        ((0.26, 0.40, 0.34), "unclear"),
        ((0.20, 0.45, 0.35), "changed"),
        ((0.20, 0.35, 0.45), "missing"),
    ],
)
def test_thresholds(probs, status):
    result = run(FakeSarvam({"u1": probabilities(*probs), "u2": probabilities(1, 0, 0)}))
    assert result["units"][0]["status"] == status


def test_unanswered_unit_is_unclear():
    result = run(FakeSarvam({"u1": probabilities(0.9, 0.05, 0.05)}))
    assert result["units"][1] == {"id": "u2", "status": "unclear", "confidence": 0.0}


def test_empty_transcript_is_unclear_and_makes_no_calls():
    fake = FakeSarvam()
    result = run(fake, transcript="  \n")
    assert {u["status"] for u in result["units"]} == {"unclear"}
    assert result["additions"] == []
    assert fake.requests == []


def test_only_new_claims_are_additions():
    claims = [("stopped tablets", "same"), ("take three", "altered"), ("the doctor says", "filler"), ("has fever", "new")]
    assert run(FakeSarvam(claims=claims))["additions"] == ["has fever"]


def test_repeated_additions_are_reported_once():
    assert run(FakeSarvam(claims=[("has fever", "new"), ("has fever ", "new")]))["additions"] == ["has fever"]


@pytest.mark.parametrize("answers", [{"said": 0.1}, {"absent": 0.1}, {"remark": 0.95}])
def test_unconfirmed_addition_is_dropped(answers):
    fake = FakeSarvam(claims=[("has fever", "new")], **answers)
    assert run(fake)["additions"] == []


@pytest.mark.parametrize(
    "chat",
    [
        [httpx.Response(400)],
        [httpx.Response(500), httpx.Response(500)],
        [httpx.Response(200, json={"choices": [{"message": {"content": '{"claims": ['}}]})],
        [httpx.Response(200, json={"choices": [{"message": {"content": None}}]})],
    ],
)
def test_failed_additions_call_is_logged_but_does_not_fail_judging(chat, caplog):
    with caplog.at_level(logging.WARNING):
        result = run(FakeSarvam(chat=chat))
    assert result["units"][0]["status"] == "intact"
    assert result["additions"] == []
    assert "Additions check failed" in caplog.text
    assert "test-key" not in caplog.text


def test_slow_additions_do_not_hold_up_the_result(monkeypatch, caplog):
    monkeypatch.setattr(judge_module, "ADDITIONS_BUDGET", 0.01)

    async def slow(*args):
        await asyncio.sleep(1)

    monkeypatch.setattr(judge_module, "_list_new_claims", slow)
    assert run(FakeSarvam())["units"][0]["status"] == "intact"
    assert "TimeoutError" in caplog.text


@pytest.mark.parametrize("status", [429, 500, 503])
def test_retries_once_then_succeeds(status):
    fake = FakeSarvam(prism=[httpx.Response(status)])
    assert run(fake)["units"][0]["status"] == "intact"
    assert fake.count("/v2/systemone") == 2


def test_gives_up_after_one_retry():
    fake = FakeSarvam(prism=[httpx.Response(503), httpx.Response(503)])
    with pytest.raises(JudgeError, match="HTTP 503"):
        run(fake)
    assert fake.count("/v2/systemone") == 2


@pytest.mark.parametrize("status", [402, 403, 422])
def test_client_errors_are_not_retried(status):
    fake = FakeSarvam(prism=[httpx.Response(status)])
    with pytest.raises(JudgeError, match=f"HTTP {status}"):
        run(fake)
    assert fake.count("/v2/systemone") == 1


@pytest.mark.parametrize("body", [{}, {"answers": None}, []])
def test_malformed_prism_response_raises_judge_error(body):
    with pytest.raises(JudgeError):
        run(FakeSarvam(prism=[httpx.Response(200, json=body)]))


def test_timeout_raises_judge_error():
    def handler(request):
        raise httpx.ReadTimeout("slow", request=request)

    with pytest.raises(JudgeError, match="ReadTimeout"):
        run(handler)


def test_missing_key_raises_judge_error_without_calling_out(monkeypatch):
    monkeypatch.setattr(judge_module, "sarvam_api_key", lambda: None)
    fake = FakeSarvam()
    with pytest.raises(JudgeError, match="SARVAM_API_KEY is not set"):
        run(fake)
    assert fake.requests == []
