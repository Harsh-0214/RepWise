"""One error format for every failure: {"detail": "a message a person can read"}.

FastAPI already uses {"detail": ...} for HTTPException. Validation errors (422) normally return
a list of objects, so we turn them into one readable sentence and keep the raw list under
"errors" for anyone who wants the field-by-field breakdown.
"""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


def validation_message(errors: list[dict]) -> str:
    """Turn Pydantic's error list into e.g. 'email: value is not a valid email'."""
    parts = []
    for error in errors:
        # loc looks like ("body", "email"); drop the "body"/"query"/"path" prefix.
        field = ".".join(str(part) for part in error.get("loc", ())[1:])
        message = error.get("msg", "is invalid")
        parts.append(f"{field}: {message}" if field else message)
    return "; ".join(parts) or "Invalid request"


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [{"loc": list(e.get("loc", ())), "msg": e.get("msg", "")} for e in exc.errors()]
        return JSONResponse(
            status_code=422,
            content={"detail": validation_message(errors), "errors": errors},
        )
