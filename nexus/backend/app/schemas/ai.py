from datetime import datetime

from pydantic import BaseModel


class AIQueryRequest(BaseModel):
    query: str
    conversation_id: str | None = None


class AIQueryResponse(BaseModel):
    answer: str
    structured_data: dict | list | None = None
    sources: list[str] = []
    mock: bool = False
    timestamp: datetime
