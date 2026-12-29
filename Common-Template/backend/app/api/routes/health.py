from fastapi import APIRouter
from app.core.config import settings
from app.core.responses import api_response

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check():
    return api_response(
        data={
            "service": settings.app_name,
            "environment": settings.app_env,
            "status": "healthy",
            "storage_backend": settings.storage_backend,
        },
        message="WorkshopCare API is running",
    )
