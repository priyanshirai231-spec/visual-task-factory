import logging

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.routes.evaluation import router as evaluation_router
from app.api.routes.tasks import router as tasks_router
from app.config import settings


logger = logging.getLogger(__name__)

app = FastAPI(
    title=settings.api_title,
    description="Deterministic visual reasoning task generation and model evaluation API.",
    version=settings.api_version,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

app.mount(
    "/generated",
    StaticFiles(directory=str(settings.generated_dir)),
    name="generated",
)
app.include_router(tasks_router, prefix="/api/v1")
app.include_router(evaluation_router, prefix="/api/v1")


def _error_response(status_code: int, code: str, message: str, details=None):
    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": code,
                "message": message,
                "details": details,
            }
        },
    )


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_request: Request, exc: StarletteHTTPException):
    message = exc.detail if isinstance(exc.detail, str) else "Request failed"
    code = "not_found" if exc.status_code == 404 else "http_error"
    return _error_response(exc.status_code, code, message)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    return _error_response(
        422,
        "validation_error",
        "Request validation failed",
        details=jsonable_encoder(exc.errors()),
    )


@app.exception_handler(Exception)
async def unexpected_exception_handler(_request: Request, exc: Exception):
    logger.exception("Unhandled API error", exc_info=exc)
    return _error_response(500, "internal_server_error", "Internal server error")


@app.get("/", tags=["status"], summary="Get API status")
def root_status():
    """Return a lightweight status response for the API root."""
    return {"status": "ok", "message": "Visual Task Factory API is running"}


@app.get("/health", tags=["status"], summary="Check API health")
def health_check():
    """Confirm that the API process is responsive."""
    return {"status": "healthy"}
