from typing import Any
from fastapi import HTTPException, status
from fastapi.responses import JSONResponse


def api_response(
    data: Any = None,
    message: str = "OK",
    status_code: int = status.HTTP_200_OK,
    success: bool = True,
    errors: Any = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "success": success,
            "message": message,
            "data": data,
            "errors": errors,
        },
    )


class AppError(HTTPException):
    def __init__(self, status_code: int, message: str, errors: Any = None) -> None:
        super().__init__(status_code=status_code, detail=message)
        self.message = message
        self.errors = errors
