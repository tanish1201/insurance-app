"""API gateway: the single entry point. Routing, JWT pre-check, request IDs,
timeouts and a circuit breaker per upstream."""
import asyncio
from uuid import uuid4

import httpx
from fastapi import Request, Response

from common.app import create_app, error
from common.auth import decode_token
from common.http import breaker_for

UPSTREAMS = {
    "auth": "http://auth-service:8001",
    "catalog": "http://catalog-service:8002",
    "cart": "http://cart-service:8003",
    "orders": "http://order-service:8004",
    "payments": "http://payment-service:8005",
    "notifications": "http://notification-service:8006",
    "ai": "http://ai-service:8007",
}
FORWARD_HEADERS = {"authorization", "content-type", "accept"}
METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"]

client = httpx.AsyncClient()
app = create_app("gateway")


@app.get("/v1/health")
async def health():
    async def check(base: str) -> dict:
        try:
            ok = (await client.get(f"{base}/health", timeout=2)).status_code == 200
        except httpx.HTTPError:
            ok = False
        return {"ok": ok, "breaker": breaker_for(base)[1].state}

    results = await asyncio.gather(*(check(base) for base in UPSTREAMS.values()))
    return {"gateway": "ok", "upstreams": dict(zip(UPSTREAMS, results))}


@app.api_route("/v1/{svc}", methods=METHODS)
@app.api_route("/v1/{svc}/{path:path}", methods=METHODS)
async def proxy(svc: str, request: Request, path: str = ""):
    base = UPSTREAMS.get(svc)
    if not base:
        return error(404, f"Unknown service '{svc}'")

    auth = request.headers.get("authorization", "")
    if auth.startswith("Bearer "):
        decode_token(auth.removeprefix("Bearer "))  # reject forged/expired tokens early

    _, breaker = breaker_for(base)
    if not breaker.allow():
        return error(503, f"{svc} is temporarily unavailable")

    request_id = request.headers.get("x-request-id") or uuid4().hex
    headers = {k: v for k, v in request.headers.items() if k in FORWARD_HEADERS}
    headers["x-request-id"] = request_id
    try:
        resp = await client.request(
            request.method, f"{base}{request.url.path}", params=request.query_params,
            content=await request.body(), headers=headers, timeout=25 if svc == "ai" else 5)
    except httpx.HTTPError:
        breaker.failure()
        return error(503, f"{svc} is temporarily unavailable")

    breaker.failure() if resp.status_code >= 500 else breaker.success()
    return Response(resp.content, status_code=resp.status_code,
                    media_type=resp.headers.get("content-type"), headers={"x-request-id": request_id})
