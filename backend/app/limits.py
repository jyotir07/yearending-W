import time
from collections import Counter, deque
from datetime import datetime, timezone

import httpx
from fastapi import Request

from . import config
from .errors import ApiError

WINDOW_SECONDS = 60
_requests: dict[str, deque[float]] = {}
_visits_by_day: dict[str, Counter[str]] = {}
_calls_by_day: Counter[str] = Counter()


def _today() -> str:
    return datetime.now(timezone.utc).date().isoformat()


async def count_paid_call(request: httpx.Request) -> None:
    # Hooked into the HTTP client, so every Sarvam call counts, including retries.
    # Kept in memory: a restart starts the day's count again.
    today = _today()
    if _calls_by_day[today] >= config.DAILY_CALL_LIMIT:
        raise ApiError(429, "daily_limit", "Dubhashi has reached its limit for today. Please come back tomorrow.")
    _calls_by_day[today] += 1


def client_ip(request: Request) -> str:
    if config.PROXY_HOPS > 0:
        forwarded = ",".join(request.headers.getlist("x-forwarded-for")).split(",")
        if len(forwarded) >= config.PROXY_HOPS and forwarded[-config.PROXY_HOPS].strip():
            return forwarded[-config.PROXY_HOPS].strip()
    return request.client.host if request.client else "unknown"


def check_rate_limit(request: Request) -> None:
    ip = client_ip(request)
    today = _today()
    for day in [day for day in _visits_by_day if day != today]:
        del _visits_by_day[day]
    visits = _visits_by_day.setdefault(today, Counter())
    if visits[ip] >= config.VISITOR_DAILY_LIMIT:
        raise ApiError(429, "visitor_limit", "You have practised a lot today. Please come back tomorrow.")

    now = time.monotonic()
    for old in [old for old, times in _requests.items() if times[-1] <= now - WINDOW_SECONDS]:
        del _requests[old]

    times = _requests.setdefault(ip, deque())
    while times and times[0] <= now - WINDOW_SECONDS:
        times.popleft()
    if len(times) >= config.RATE_LIMIT_PER_MINUTE:
        raise ApiError(429, "rate_limited", "That was a lot of tries. Please wait a minute and go again.")
    times.append(now)
    visits[ip] += 1


def refund_visit(request: Request) -> None:
    # Only the day's count. The minute's count stays, so refused requests can't be sent without end.
    visits = _visits_by_day.get(_today(), Counter())
    ip = client_ip(request)
    if visits[ip] > 0:
        visits[ip] -= 1
