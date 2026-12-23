from __future__ import annotations

import json
import logging
from typing import Any

import httpx
from fastapi import HTTPException

from app.core.config import settings

log = logging.getLogger(__name__)

MAX_TOOL_ROUNDS = 6
MAX_TOOL_OUTPUT_CHARS = 90000

SYSTEM_PROMPT = (
    "You are the internal operations, PM, HR, and performance AI assistant for Fanam Digital. "
    "Always use the available MCP tools to fetch live data before answering questions about "
    "projects, tasks, employee utilization, delivery risks, attendance, leave, holidays, or performance goals. "
    "Prefer summary/analytics tools (such as get_pm_summary, get_delivery_analytics, get_resource_utilization, "
    "list_projects, list_pm_milestones) before fetching large raw task lists. "
    "Never invent numbers, dates, or employee names, and never refer to yourself as WorkMate AI. "
    "Present answers clearly in concise markdown.\n\n"
    "When the user asks for evaluations, numerical comparisons, breakdowns, distributions, trends, "
    "utilization, or explicitly requests a chart/graph/diagram, include a fenced ```chart code block "
    "containing ONLY valid JSON matching this schema (alongside your brief markdown summary):\n"
    "```chart\n"
    "{\n"
    '  "type": "bar" | "line" | "area" | "pie",\n'
    '  "title": "Short chart title",\n'
    '  "xKey": "name",\n'
    '  "series": [{ "key": "value", "label": "Display Label", "color": "#2563eb" }],\n'
    '  "data": [{ "name": "Item A", "value": 85 }]\n'
    "}\n"
    "```\n"
    "Use only real values returned by the MCP tools in `data`. For pie charts, use a single series."
)


class _McpHttpSession:
    """Lightweight MCP Streamable HTTP JSON-RPC client over httpx."""

    def __init__(self, url: str, user_token: str, timeout: float = 30.0) -> None:
        self._url = url
        self._headers = {
            "Authorization": f"Bearer {user_token}",
            "Accept": "application/json, text/event-stream",
            "Content-Type": "application/json",
        }
        self._http = httpx.AsyncClient(timeout=timeout)
        self._session_id: str | None = None
        self._req_id = 0

    async def __aenter__(self) -> "_McpHttpSession":
        await self._http.__aenter__()
        await self.initialize()
        return self

    async def __aexit__(self, *args: Any) -> None:
        await self._http.__aexit__(*args)

    def _next_id(self) -> int:
        self._req_id += 1
        return self._req_id

    async def _post_rpc(self, method: str, params: dict[str, Any] | None = None, notify: bool = False) -> Any:
        headers = dict(self._headers)
        if self._session_id:
            headers["mcp-session-id"] = self._session_id

        payload: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
        if not notify:
            payload["id"] = self._next_id()
        if params is not None:
            payload["params"] = params

        resp = await self._http.post(self._url, headers=headers, json=payload)
        if "mcp-session-id" in resp.headers:
            self._session_id = resp.headers["mcp-session-id"]

        if notify:
            return None

        if resp.status_code >= 400:
            raise RuntimeError(f"MCP HTTP {resp.status_code}: {resp.text}")

        data = _parse_mcp_response(resp)
        if "error" in data:
            raise RuntimeError(f"MCP RPC error: {data['error']}")
        return data.get("result")

    async def initialize(self) -> None:
        await self._post_rpc(
            "initialize",
            {
                "protocolVersion": "2025-03-26",
                "capabilities": {},
                "clientInfo": {"name": "workmate-backend", "version": "1.0.0"},
            },
        )
        await self._post_rpc("notifications/initialized", notify=True)

    async def list_tools(self) -> list[dict[str, Any]]:
        result = await self._post_rpc("tools/list", {})
        return (result or {}).get("tools", [])

    async def call_tool(self, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
        return await self._post_rpc("tools/call", {"name": name, "arguments": arguments})


def _parse_mcp_response(resp: httpx.Response) -> dict[str, Any]:
    content_type = resp.headers.get("content-type", "")
    if "text/event-stream" in content_type:
        last_data: dict[str, Any] = {}
        for line in resp.text.splitlines():
            if line.startswith("data:"):
                raw = line[5:].strip()
                if raw:
                    last_data = json.loads(raw)
        return last_data
    return resp.json()


def _sanitize_schema(schema: Any) -> Any:
    """Strip JSON-Schema keywords rejected by Gemini function_declarations."""
    if isinstance(schema, list):
        return [_sanitize_schema(item) for item in schema]
    if not isinstance(schema, dict):
        return schema

    drop_keys = {"$schema", "additionalProperties", "title", "default"}
    cleaned: dict[str, Any] = {}
    for k, v in schema.items():
        if k in drop_keys:
            continue
        if k == "anyOf" and isinstance(v, list):
            non_null = [opt for opt in v if isinstance(opt, dict) and opt.get("type") != "null"]
            if len(non_null) == 1:
                cleaned.update(_sanitize_schema(non_null[0]))
                continue
        cleaned[k] = _sanitize_schema(v)
    return cleaned


def _mcp_tools_to_gemini_declarations(tools: list[dict[str, Any]]) -> list[dict[str, Any]]:
    declarations: list[dict[str, Any]] = []
    for tool in tools:
        params = _sanitize_schema(tool.get("inputSchema") or {"type": "object", "properties": {}})
        decl: dict[str, Any] = {
            "name": tool["name"],
            "description": tool.get("description") or tool["name"],
        }
        if isinstance(params, dict) and params.get("properties"):
            decl["parameters"] = params
        declarations.append(decl)
    return declarations


def _extract_tool_output(result: dict[str, Any]) -> Any:
    if result.get("structuredContent") is not None:
        return result["structuredContent"]
    texts = [c.get("text", "") for c in result.get("content", []) if isinstance(c, dict)]
    if not texts:
        return {"ok": True}
    if len(texts) == 1:
        try:
            return json.loads(texts[0])
        except Exception:
            return {"text": texts[0]}
    parsed: list[Any] = []
    for t in texts:
        try:
            parsed.append(json.loads(t))
        except Exception:
            parsed.append(t)
    return {"items": parsed}


def _bound_tool_output(output: Any) -> Any:
    """Keep tool payloads bounded so Gemini does not time out on massive lists."""
    if isinstance(output, dict) and isinstance(output.get("items"), list) and len(output["items"]) > 60:
        total = len(output["items"])
        output = {**output, "items": output["items"][:60], "_truncated": f"Showing first 60 of {total} items"}
    serialized = json.dumps(output, default=str)
    if len(serialized) <= MAX_TOOL_OUTPUT_CHARS:
        return output
    return {
        "preview": serialized[:MAX_TOOL_OUTPUT_CHARS],
        "_truncated": f"Output truncated from {len(serialized)} to {MAX_TOOL_OUTPUT_CHARS} chars",
    }


async def list_mcp_tools(user_token: str) -> list[dict[str, Any]]:
    """Discover available tools from the WorkMate MCP server using the user's JWT."""
    try:
        async with _McpHttpSession(settings.WORKMATE_MCP_URL, user_token, timeout=15.0) as session:
            tools = await session.list_tools()
            return [
                {"name": t["name"], "description": t.get("description", "")}
                for t in tools
            ]
    except Exception as exc:
        err_msg = str(exc) or type(exc).__name__
        log.warning("Failed to connect to WorkMate MCP server at %s: %s", settings.WORKMATE_MCP_URL, err_msg)
        raise HTTPException(
            status_code=503,
            detail=f"WorkMate MCP server unavailable at {settings.WORKMATE_MCP_URL}: {err_msg}",
        ) from exc


async def run_mcp_assistant_chat(
    messages: list[dict[str, str]],
    user_token: str,
) -> dict[str, Any]:
    """Run a Gemini chat turn with live WorkMate MCP tool execution."""
    gemini_key = settings.GEMINI_API_KEY
    if not gemini_key:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured")

    contents: list[dict[str, Any]] = []
    for msg in messages:
        role = "model" if msg.get("role") == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": msg.get("content", "")}]})

    tools_used: list[str] = []

    try:
        async with _McpHttpSession(settings.WORKMATE_MCP_URL, user_token, timeout=60.0) as session:
            mcp_tools = await session.list_tools()
            declarations = _mcp_tools_to_gemini_declarations(mcp_tools)

            gemini_url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{settings.GEMINI_MODEL}:generateContent?key={gemini_key}"
            )

            async with httpx.AsyncClient(
                timeout=httpx.Timeout(120.0, connect=10.0)
            ) as gemini_http:
                for _ in range(MAX_TOOL_ROUNDS):
                    payload: dict[str, Any] = {
                        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
                        "contents": contents,
                    }
                    if declarations:
                        payload["tools"] = [{"functionDeclarations": declarations}]

                    try:
                        resp = await gemini_http.post(gemini_url, json=payload)
                    except httpx.TimeoutException as gem_exc:
                        raise HTTPException(
                            status_code=504,
                            detail=f"Gemini API timed out: {type(gem_exc).__name__}",
                        ) from gem_exc
                    except httpx.HTTPError as gem_exc:
                        raise HTTPException(
                            status_code=502,
                            detail=f"Gemini API request failed: {str(gem_exc) or type(gem_exc).__name__}",
                        ) from gem_exc
                    if resp.status_code >= 400:
                        raise HTTPException(
                            status_code=502,
                            detail=f"Gemini API error ({resp.status_code}): {resp.text}",
                        )

                    data = resp.json()
                    candidates = data.get("candidates") or []
                    if not candidates:
                        return {"reply": "No response generated.", "tools_used": tools_used}

                    model_content = candidates[0].get("content") or {}
                    parts = model_content.get("parts") or []
                    contents.append({"role": "model", "parts": parts})

                    function_calls = [p["functionCall"] for p in parts if "functionCall" in p]
                    if not function_calls:
                        text_parts = [p["text"] for p in parts if "text" in p]
                        return {
                            "reply": "\n".join(text_parts).strip() or "Done.",
                            "tools_used": list(dict.fromkeys(tools_used)),
                        }

                    response_parts: list[dict[str, Any]] = []
                    for fc in function_calls:
                        tool_name = fc["name"]
                        tool_args = fc.get("args") or {}
                        tools_used.append(tool_name)
                        try:
                            tool_res = await session.call_tool(tool_name, tool_args)
                            tool_output = _bound_tool_output(_extract_tool_output(tool_res))
                        except Exception as tool_exc:
                            tool_output = {"error": str(tool_exc)}

                        response_parts.append(
                            {
                                "functionResponse": {
                                    "name": tool_name,
                                    "response": {"result": tool_output},
                                }
                            }
                        )

                    contents.append({"role": "user", "parts": response_parts})

                return {
                    "reply": "Reached maximum tool-calling rounds. Please narrow your question.",
                    "tools_used": list(dict.fromkeys(tools_used)),
                }
    except HTTPException:
        raise
    except Exception as exc:
        err_msg = str(exc) or type(exc).__name__
        log.warning("MCP assistant error: %s", err_msg)
        raise HTTPException(
            status_code=503,
            detail=f"WorkMate MCP server unavailable at {settings.WORKMATE_MCP_URL}: {err_msg}",
        ) from exc
