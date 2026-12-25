import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
SCENES_DIR = Path(__file__).parent / "scenes"
AUDIO_CACHE_DIR = REPO_ROOT / ".cache" / "audio"

MAX_AUDIO_BYTES = 3 * 1024 * 1024
MAX_AUDIO_SECONDS = 30

RATE_LIMIT_PER_MINUTE = int(os.environ.get("RATE_LIMIT_PER_MINUTE", "30"))
# How many reverse proxies we run behind. X-Forwarded-For is ignored at 0,
# because anyone can send that header and dodge the rate limit.
PROXY_HOPS = int(os.environ.get("PROXY_HOPS", "0"))


def sarvam_api_key() -> str | None:
    if key := os.environ.get("SARVAM_API_KEY", "").strip():
        return key
    env_file = REPO_ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip() == "SARVAM_API_KEY":
                return value.strip().strip("\"'") or None
    return None
