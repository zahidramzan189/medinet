import re
import time

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core import rate_limit
from app.core.config import DEV_ORIGIN_RE, settings


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "geolocation=(self), camera=(), microphone=()")
        if settings.is_production:
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Global per-IP API rate limit. Login has its own stricter limiter."""

    async def dispatch(self, request: Request, call_next):
        if request.url.path.startswith(settings.API_V1_PREFIX) and settings.ENVIRONMENT != "test":
            ip = request.client.host if request.client else "unknown"
            key = f"rl:api:{ip}:{int(time.time() // 60)}"
            if rate_limit.is_limited(key, settings.API_RATE_LIMIT_PER_MINUTE, 60):
                return JSONResponse({"detail": "Too many requests"}, status_code=429, headers={"Retry-After": "60"})
        return await call_next(request)


class CSRFOriginMiddleware(BaseHTTPMiddleware):
    """The refresh token lives in a cookie, so cookie-authenticated endpoints check Origin.

    Bearer-token endpoints are not CSRF-able (the browser never attaches the header automatically).
    """

    COOKIE_PATHS = ("/auth/refresh", "/auth/logout")

    async def dispatch(self, request: Request, call_next):
        if request.method == "POST" and request.url.path.endswith(self.COOKIE_PATHS):
            origin = request.headers.get("origin")
            dev_ok = not settings.is_production and origin and re.match(DEV_ORIGIN_RE, origin)
            if origin and origin not in settings.CORS_ORIGINS and not dev_ok:
                return JSONResponse({"detail": "Cross-site request blocked"}, status_code=403)
        return await call_next(request)
