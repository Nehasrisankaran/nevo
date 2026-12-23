from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.core.deps import get_current_active_user
from app.core.security import oauth2_scheme
from app.models.models import User
from app.services.assistant_export import ExportFormat, generate_export
from app.services.mcp_assistant import list_mcp_tools, run_mcp_assistant_chat

router = APIRouter(prefix="/assistant", tags=["assistant"])


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=8000)


class AssistantChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(..., min_length=1, max_length=30)


class AssistantChatResponse(BaseModel):
    reply: str
    tools_used: list[str] = []


@router.get("/tools")
async def get_assistant_tools(
    token: str = Depends(oauth2_scheme),
    _current_user: User = Depends(get_current_active_user),
):
    tools = await list_mcp_tools(user_token=token)
    return {"tools": tools}


@router.post("/chat", response_model=AssistantChatResponse)
async def assistant_chat(
    body: AssistantChatRequest,
    token: str = Depends(oauth2_scheme),
    _current_user: User = Depends(get_current_active_user),
):
    return await run_mcp_assistant_chat(
        messages=[m.model_dump() for m in body.messages],
        user_token=token,
    )


class AssistantExportRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=100000)
    format: ExportFormat
    title: str = Field(default="AI Assistant Report", max_length=200)


@router.post("/export")
async def export_assistant_response(
    body: AssistantExportRequest,
    _current_user: User = Depends(get_current_active_user),
):
    data, media_type, filename = generate_export(body.content, body.format, body.title)
    return Response(
        content=data,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
