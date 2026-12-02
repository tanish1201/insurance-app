"""FastAPI factory: /health plus one error shape for every service:
{"error": {"code": "...", "message": "..."}}"""
import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from common.http import Unavailable

CODES = {400: "bad_request", 401: "unauthorized", 403: "forbidden", 404: "not_found",
         409: "conflict", 422: "validation_error", 503: "unavailable"}


def error(status: int, message: str) -> JSONResponse:
    return JSONResponse({"error": {"code": CODES.get(status, "error"), "message": message}}, status_code=status)


def create_app(name: str, **kwargs) -> FastAPI:
    logging.basicConfig(level=logging.INFO)
    app = FastAPI(title=name, **kwargs)

    @app.get("/health")
    def health():
        return {"ok": True, "service": name}

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException):
        return error(exc.status_code, str(exc.detail))

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        first = exc.errors()[0] if exc.errors() else {}
        field = ".".join(str(p) for p in first.get("loc", [])[1:])
        return error(422, f"{field}: {first.get('msg', 'invalid input')}" if field else "Invalid input")

    @app.exception_handler(Unavailable)
    async def unavailable(_: Request, exc: Unavailable):
        return error(503, f"{exc.upstream.split(':')[0]} is temporarily unavailable")

    return app
