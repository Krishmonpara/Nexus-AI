from typing import Any, Generic, Optional, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class ErrorDetail(BaseModel):
    code: str
    message: str


class Meta(BaseModel):
    total: Optional[int] = None
    page: Optional[int] = None
    per_page: Optional[int] = None


class ApiResponse(BaseModel, Generic[T]):
    data: Optional[T] = None
    meta: Optional[Meta] = None
    error: Optional[ErrorDetail] = None


def ok(data: Any, meta: Optional[Meta] = None) -> dict:
    return {"data": data, "meta": meta.model_dump() if meta else None, "error": None}


def err(code: str, message: str) -> dict:
    return {"data": None, "meta": None, "error": {"code": code, "message": message}}
