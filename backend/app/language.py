import re

from .errors import ApiError
from .scenes import DOCTOR_LANG, LANGUAGES

ENGLISH_WORDS = set(
    "the a an and or but of for with from in on at if you your she her he his they them it its is are was were "
    "be been has have had i i'm my we will would can could should not don't doesn't didn't isn't that this there "
    "when then than so because after before any please take".split()
)
# Real answers to Dadi in evals/ reach 0.02 and heavy code-mixing 0.25. Plain English starts at 0.37.
MAX_ENGLISH_SHARE = 0.33
MIN_WORDS = 5


def english_share(text: str) -> float:
    words = re.findall(r"[^\W\d_]+(?:'[^\W\d_]+)?", text.lower().replace("’", "'"))
    return sum(word in ENGLISH_WORDS for word in words) / max(len(words), 1)


def mostly_indian_script(words: list[str]) -> bool:
    return sum(any(c.isalpha() and not c.isascii() for c in word) for word in words) > len(words) / 2


def check_answer_language(transcript: str, answer_lang: str, lang: str) -> None:
    # Split on spaces, because the pattern above breaks Indian-script words at their vowel signs.
    words = transcript.split()
    if len(words) < MIN_WORDS:
        return
    language = next(l["name"] for l in LANGUAGES if l["code"] == lang)
    share = english_share(transcript)
    # Clipped English like "stopped BP tablets, cost too much" also has a share of 0, so check the script too.
    # Hindi typed in English letters gets through.
    if answer_lang == DOCTOR_LANG and share == 0 and mostly_indian_script(words):
        raise ApiError(
            422,
            "wrong_language",
            f"The doctor speaks English, and there was hardly any in that. Mixing in some {language} is fine.",
        )
    if answer_lang != DOCTOR_LANG and share >= MAX_ENGLISH_SHARE:
        raise ApiError(
            422,
            "wrong_language",
            f"That was in English, and Dadi speaks {language}. Say it the way she would understand.",
        )
