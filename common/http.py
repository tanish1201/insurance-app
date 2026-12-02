"""Service-to-service HTTP with a timeout and a circuit breaker per upstream host."""
import time
from urllib.parse import urlsplit

import httpx


class Unavailable(Exception):
    """The upstream is down, too slow, or its breaker is open. Mapped to HTTP 503."""
    def __init__(self, upstream: str):
        super().__init__(upstream)
        self.upstream = upstream


class CircuitBreaker:
    """Closed → open after `threshold` failures → half-open after `reset_after` seconds."""
    def __init__(self, threshold: int = 5, reset_after: float = 30):
        self.threshold, self.reset_after = threshold, reset_after
        self.failures, self.opened_at = 0, None

    @property
    def state(self) -> str:
        if self.opened_at is None:
            return "closed"
        return "half-open" if time.time() - self.opened_at >= self.reset_after else "open"

    def allow(self) -> bool:
        return self.state != "open"

    def success(self) -> None:
        self.failures, self.opened_at = 0, None

    def failure(self) -> None:
        self.failures += 1
        if self.failures >= self.threshold or self.state == "half-open":
            self.opened_at = time.time()


breakers: dict[str, CircuitBreaker] = {}


def breaker_for(url: str) -> tuple[str, CircuitBreaker]:
    host = urlsplit(url).netloc
    return host, breakers.setdefault(host, CircuitBreaker())


def call(method: str, url: str, *, timeout: float = 5, **kwargs) -> httpx.Response:
    host, b = breaker_for(url)
    if not b.allow():
        raise Unavailable(host)
    try:
        resp = httpx.request(method, url, timeout=timeout, **kwargs)
    except httpx.HTTPError:
        b.failure()
        raise Unavailable(host)
    if resp.status_code >= 500:
        b.failure()
    else:
        b.success()
    return resp
