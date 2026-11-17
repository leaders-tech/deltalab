"""Count login and sign-up attempts per visitor so nobody can guess passwords at full speed.

Edit this file when the attempt limits or the way a visitor is recognized change.
Do not copy this file. Use the one limiter stored on the app for every auth endpoint.
"""

from __future__ import annotations

from collections import deque
from time import monotonic

from aiohttp import web

from backend.http.json_api import AppError


class RateLimiter:
    """Allow at most `limit` attempts per key inside a sliding `window_seconds` window. Lives in memory."""

    def __init__(self, limit: int, window_seconds: float) -> None:
        self.limit = limit
        self.window_seconds = window_seconds
        self._attempts: dict[str, deque[float]] = {}

    def hit(self, key: str, now: float | None = None) -> bool:
        """Record one attempt. Returns False when the key already used up its attempts."""
        current = monotonic() if now is None else now
        attempts = self._attempts.setdefault(key, deque())
        while attempts and current - attempts[0] > self.window_seconds:
            attempts.popleft()
        if len(attempts) >= self.limit:
            return False
        attempts.append(current)
        # Forget keys that went quiet so the dictionary does not grow forever.
        if len(self._attempts) > 10_000:
            for stale_key in [k for k, v in self._attempts.items() if not v or current - v[-1] > self.window_seconds]:
                del self._attempts[stale_key]
        return True

    def reset(self) -> None:
        self._attempts.clear()


def client_ip(request: web.Request) -> str:
    # tlfpaas puts Caddy in front of the backend. Caddy writes the visitor address into X-Forwarded-For.
    forwarded = request.headers.get("X-Forwarded-For", "")
    if forwarded:
        return forwarded.split(",")[-1].strip()
    return request.remote or "unknown"


def check_rate_limit(request: web.Request, limiter: RateLimiter, action: str) -> None:
    if not limiter.hit(f"{action}:{client_ip(request)}"):
        raise AppError(429, "too_many_attempts", "Слишком много попыток. Подождите несколько минут и попробуйте снова.")
