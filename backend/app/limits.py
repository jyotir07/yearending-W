import time
from collections import deque

from fastapi import Request

from . import config
from .errors import ApiError

WINDOW_SECONDS = 60
_requests: dict[str, deque[float]] = {}


def client_ip(request: Request) -> str:
    if config.PROXY_HOPS > 0:
        forwarded = ",".join(request.headers.getlist("x-forwarded-for")).split(",")
        if len(forwarded) >= config.PROXY_HOPS and forwarded[-config.PROXY_HOPS].strip():
            return forwarded[-config.PROXY_HOPS].strip()
    return request.client.host if request.client else "unknown"


def check_rate_limit(request: Request) -> None:
    now = time.monotonic()
    for ip in [ip for ip, times in _requests.items() if times[-1] <= now - WINDOW_SECONDS]:
        del _requests[ip]

    times = _requests.setdefault(client_ip(request), deque())
    while times and times[0] <= now - WINDOW_SECONDS:
        times.popleft()
    if len(times) >= config.RATE_LIMIT_PER_MINUTE:
        raise ApiError(429, "rate_limited", "That was a lot of tries. Please wait a minute and go again.")
    times.append(now)
