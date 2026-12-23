from __future__ import annotations

import json
import httpx
import pytest

from app.services.assistant_export import generate_export
from app.services.mcp_assistant import (
    _extract_tool_output,
    _mcp_tools_to_gemini_declarations,
    _parse_mcp_response,
    _sanitize_schema,
)


def test_sanitize_schema_removes_unsupported_keys_and_unwraps_anyof():
    raw = {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": "Args",
        "type": "object",
        "additionalProperties": False,
        "properties": {
            "timeframe": {"type": "string", "default": "this_month"},
            "project_id": {
                "anyOf": [{"type": "integer"}, {"type": "null"}],
                "default": None,
            },
        },
    }
    cleaned = _sanitize_schema(raw)
    assert "$schema" not in cleaned
    assert "additionalProperties" not in cleaned
    assert "default" not in cleaned["properties"]["timeframe"]
    assert cleaned["properties"]["project_id"] == {"type": "integer"}


def test_mcp_tools_to_gemini_declarations():
    tools = [
        {
            "name": "get_pm_summary",
            "description": "Executive summary",
            "inputSchema": {
                "type": "object",
                "properties": {"timeframe": {"type": "string"}},
            },
        }
    ]
    decls = _mcp_tools_to_gemini_declarations(tools)
    assert len(decls) == 1
    assert decls[0]["name"] == "get_pm_summary"
    assert decls[0]["parameters"]["properties"]["timeframe"] == {"type": "string"}


def test_parse_mcp_response_supports_json_and_sse():
    json_resp = httpx.Response(
        200,
        headers={"content-type": "application/json"},
        json={"jsonrpc": "2.0", "id": 1, "result": {"tools": []}},
    )
    assert _parse_mcp_response(json_resp)["result"] == {"tools": []}

    sse_body = "event: message\ndata: " + json.dumps({"jsonrpc": "2.0", "id": 2, "result": {"ok": True}}) + "\n\n"
    sse_resp = httpx.Response(
        200,
        headers={"content-type": "text/event-stream"},
        text=sse_body,
    )
    assert _parse_mcp_response(sse_resp)["result"] == {"ok": True}


def test_extract_tool_output_handles_structured_and_text_content():
    assert _extract_tool_output({"structuredContent": {"a": 1}}) == {"a": 1}
    assert _extract_tool_output({"content": [{"type": "text", "text": '{"x": 2}'}]}) == {"x": 2}
    assert _extract_tool_output({"content": [{"type": "text", "text": '{"id": 1}'}, {"type": "text", "text": '{"id": 2}'}]}) == {
        "items": [{"id": 1}, {"id": 2}]
    }


def test_generate_export_pdf_excel_word():
    sample_md = (
        "## Utilization Summary\n\n"
        "- Team average is 82%\n\n"
        "| Name | Utilization |\n"
        "| --- | --- |\n"
        "| Asha | 85% |\n\n"
        "```chart\n"
        '{"type":"bar","title":"Team Util","xKey":"name","data":[{"name":"Asha","value":85}]}\n'
        "```\n"
    )
    pdf_bytes, pdf_mime, pdf_name = generate_export(sample_md, "pdf", "Test Report")
    assert pdf_mime == "application/pdf"
    assert pdf_name.endswith(".pdf")
    assert pdf_bytes.startswith(b"%PDF")

    xlsx_bytes, xlsx_mime, xlsx_name = generate_export(sample_md, "excel", "Test Report")
    assert "spreadsheetml" in xlsx_mime
    assert xlsx_name.endswith(".xlsx")
    assert xlsx_bytes[:2] == b"PK"  # ZIP-based .xlsx

    doc_bytes, doc_mime, doc_name = generate_export(sample_md, "word", "Test Report")
    assert doc_mime == "application/msword"
    assert doc_name.endswith(".doc")
    assert b"<table>" in doc_bytes and b"Asha" in doc_bytes
