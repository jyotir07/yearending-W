import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path


def load_key():
    if key := os.environ.get("SARVAM_API_KEY"):
        return key.strip()
    env_file = Path(__file__).parent / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8-sig").splitlines():
            name, _, value = line.partition("=")
            if name.strip() == "SARVAM_API_KEY":
                return value.strip().strip("\"'")
    return None


def main():
    key = load_key()
    if not key:
        sys.exit("SARVAM_API_KEY not found in environment or .env")

    request = urllib.request.Request(
        "https://api.sarvam.ai/text-lid",
        data=json.dumps({"input": "नमस्ते, आप कैसे हैं?"}).encode(),
        headers={"api-subscription-key": key, "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            result = json.load(response)
    except urllib.error.HTTPError as e:
        sys.exit(f"FAILED: HTTP {e.code}\n{e.read().decode(errors='replace')}")
    except OSError as e:
        sys.exit(f"Could not reach Sarvam, key not tested: {e}")

    print(f"Key works. Detected language: {result.get('language_code')}")


if __name__ == "__main__":
    main()
