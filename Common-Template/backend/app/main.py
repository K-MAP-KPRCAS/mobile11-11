from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import auth, breakdowns, dashboard, health, machines, notifications, services
from app.core.config import settings
from app.core.responses import AppError, api_response


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="WorkshopCare REST API for machine maintenance, service history, breakdowns, and reminders.",
        docs_url="/docs",
        redoc_url="/redoc",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(AppError)
    async def app_error_handler(_request: Request, exc: AppError):
        return api_response(
            data=None,
            message=exc.message,
            status_code=exc.status_code,
            success=False,
            errors=exc.errors,
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_request: Request, exc: RequestValidationError):
        return api_response(
            data=None,
            message="Validation failed",
            status_code=422,
            success=False,
            errors=exc.errors(),
        )

    @app.exception_handler(Exception)
    async def generic_error_handler(_request: Request, _exc: Exception):
        return api_response(
            data=None,
            message="Internal server error",
            status_code=500,
            success=False,
        )

    app.include_router(health.router)
    app.include_router(auth.router, prefix=settings.api_v1_prefix)
    app.include_router(dashboard.router, prefix=settings.api_v1_prefix)
    app.include_router(machines.router, prefix=settings.api_v1_prefix)
    app.include_router(services.router, prefix=settings.api_v1_prefix)
    app.include_router(breakdowns.router, prefix=settings.api_v1_prefix)
    app.include_router(notifications.router, prefix=settings.api_v1_prefix)

    return app


app = create_app()
