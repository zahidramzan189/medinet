import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api.v1 import (
    admin,
    ai,
    analytics,
    auth,
    deliveries,
    inventory,
    medicines,
    notifications,
    pharmacies,
    reservations,
    search,
    users,
)
from app.core.config import DEV_ORIGIN_RE, settings

# Production frontend on Render — always allowed
PROD_FRONTEND = "https://medinet-1-dy96.onrender.com"
if PROD_FRONTEND not in settings.CORS_ORIGINS:
    settings.CORS_ORIGINS.append(PROD_FRONTEND)

from app.core.database import engine
from app.middleware.security import (
    CSRFOriginMiddleware,
    RateLimitMiddleware,
    SecurityHeadersMiddleware,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

app = FastAPI(
    title=settings.APP_NAME, version="1.0.0",
    description="MediNet — Medicine Availability Network. Inventory shown is real pharmacy data; sample data is labelled `is_sample_data`.",
    docs_url="/docs", redoc_url="/redoc", openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
)

app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimitMiddleware)
app.add_middleware(CSRFOriginMiddleware)
# In development also accept localhost / 127.0.0.1 / LAN IPs on any port, so opening the site as
# http://127.0.0.1:3000 or from a phone on the same Wi-Fi doesn't silently break every API call.
app.add_middleware(CORSMiddleware, allow_origins=settings.CORS_ORIGINS, allow_credentials=True,
                   allow_origin_regex=None if settings.is_production else DEV_ORIGIN_RE,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type"])

for r in (auth, users, pharmacies, medicines, search, inventory, reservations, notifications, analytics, ai, deliveries, admin):
    app.include_router(r.router, prefix=settings.API_V1_PREFIX)


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    errors = [{"field": ".".join(str(p) for p in e["loc"][1:]), "message": e["msg"]} for e in exc.errors()]
    return JSONResponse({"detail": "Validation failed", "errors": errors}, status_code=422)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    """Starlette runs this handler outside CORSMiddleware, so without these headers the browser hides the
    500 behind a CORS error and the frontend can only say "can't connect". Add them back for allowed origins."""
    logging.getLogger("medinet").exception("Unhandled error on %s", request.url.path)
    headers = {}
    origin = request.headers.get("origin")
    import re
    if origin and (origin in settings.CORS_ORIGINS or (not settings.is_production and re.match(DEV_ORIGIN_RE, origin))):
        headers = {"Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true", "Vary": "Origin"}
    return JSONResponse({"detail": "Something went wrong on the server. Please try again."}, status_code=500, headers=headers)

@app.on_event("startup")
def start_background_jobs():
    if settings.INLINE_JOBS:
        from app.workers import inline_jobs
        inline_jobs.start()
@app.get("/health", tags=["meta"])
def health():
    try:
        with engine.connect() as c:
            c.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False
    from app.services.email import is_configured
    return {"status": "ok" if db_ok else "degraded", "database": db_ok, "environment": settings.ENVIRONMENT,
            "integrations": {"smtp": is_configured(), "llm": bool(settings.LLM_API_KEY)}}
