"""Fixed-window rate limiter backed by Redis, with an in-process fallback.

Redis is optional. If it isn't running, the first failed call opens a circuit breaker for
REDIS_RETRY_SECONDS: during that time every call goes straight to the in-memory counter instead of
waiting for a connection timeout. (Previously each request paid ~0.5–1 s per Redis call when Redis was
down — on Windows "localhost" is tried twice, IPv6 then IPv4 — which made login take 10+ seconds.)
Set RATE_LIMIT_BACKEND=memory to never contact Redis (the default for local development).
"""
import logging
import threading
import time

from app.core.config import settings

log = logging.getLogger("medinet.ratelimit")
REDIS_RETRY_SECONDS = 60

_local: dict[str, tuple[int, float]] = {}
_lock = threading.Lock()
_redis = None
_down_until = 0.0
_warned = False


def _client():
    """Return a Redis client, or None when disabled / recently unreachable."""
    global _redis
    if settings.RATE_LIMIT_BACKEND == "memory" or time.monotonic() < _down_until:
        return None
    if _redis is None:
        try:
            import redis

            # 127.0.0.1 instead of localhost avoids a slow IPv6 attempt on Windows.
            url = settings.REDIS_URL.replace("//localhost", "//127.0.0.1")
            _redis = redis.Redis.from_url(url, socket_connect_timeout=0.25, socket_timeout=0.25)
        except Exception:  # pragma: no cover - redis package missing
            _trip()
            return None
    return _redis


def _trip() -> None:
    global _down_until, _warned
    _down_until = time.monotonic() + REDIS_RETRY_SECONDS
    if not _warned:
        log.warning("Redis unavailable at %s — using in-memory rate limiting (retrying every %ss)", settings.REDIS_URL, REDIS_RETRY_SECONDS)
        _warned = True


def _local_hit(key: str, window: int) -> int:
    now = time.time()
    with _lock:
        if len(_local) > 50_000:  # keep memory bounded
            cutoff = now - 3600
            for k in [k for k, (_, start) in _local.items() if start < cutoff]:
                _local.pop(k, None)
        count, start = _local.get(key, (0, now))
        if now - start >= window:
            count, start = 0, now
        count += 1
        _local[key] = (count, start)
        return count


def hit(key: str, window_seconds: int) -> int:
    """Increment and return the counter for `key` in the current window."""
    r = _client()
    if r is not None:
        try:
            pipe = r.pipeline()
            pipe.incr(key)
            pipe.expire(key, window_seconds, nx=True)
            count, _ = pipe.execute()
            return int(count)
        except Exception:
            _trip()
    return _local_hit(key, window_seconds)


def reset(key: str) -> None:
    r = _client()
    if r is not None:
        try:
            r.delete(key)
        except Exception:
            _trip()
    with _lock:
        _local.pop(key, None)


def is_limited(key: str, limit: int, window_seconds: int) -> bool:
    return hit(key, window_seconds) > limit
