from __future__ import annotations

import html
import io
import json
import re
from typing import Any, Literal

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

ExportFormat = Literal["pdf", "excel", "word"]

_CHART_RE = re.compile(r"```chart\s*\n(.*?)```", re.DOTALL)


def _extract_tables_and_blocks(markdown_text: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Extract structured tables (from markdown tables & ```chart blocks) and text blocks."""
    tables: list[dict[str, Any]] = []
    blocks: list[dict[str, Any]] = []

    def _replace_chart(match: re.Match[str]) -> str:
        raw = match.group(1).strip()
        try:
            spec = json.loads(raw)
            data = spec.get("data") or []
            if isinstance(data, list) and data and isinstance(data[0], dict):
                headers = list(data[0].keys())
                rows = [[str(row.get(h, "")) for h in headers] for row in data]
                tables.append({
                    "title": spec.get("title") or "Chart Data",
                    "headers": headers,
                    "rows": rows,
                })
        except Exception:
            pass
        return ""

    cleaned = _CHART_RE.sub(_replace_chart, markdown_text)
    lines = cleaned.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        # Detect markdown table: | a | b | followed by | --- | --- |
        if (
            stripped.startswith("|")
            and i + 1 < len(lines)
            and re.match(r"^\|[\s:|-]+\|$", lines[i + 1].strip())
        ):
            headers = [c.strip() for c in stripped.strip("|").split("|")]
            i += 2
            rows: list[list[str]] = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                row = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                while len(row) < len(headers):
                    row.append("")
                rows.append(row[: len(headers)])
                i += 1
            table_data = {"title": f"Table {len(tables) + 1}", "headers": headers, "rows": rows}
            tables.append(table_data)
            blocks.append({"type": "table", **table_data})
            continue

        if stripped.startswith("### "):
            blocks.append({"type": "heading", "level": 3, "text": stripped[4:].strip()})
        elif stripped.startswith("## "):
            blocks.append({"type": "heading", "level": 2, "text": stripped[3:].strip()})
        elif stripped.startswith("# "):
            blocks.append({"type": "heading", "level": 1, "text": stripped[2:].strip()})
        elif stripped.startswith("- ") or stripped.startswith("* "):
            blocks.append({"type": "bullet", "text": stripped[2:].strip()})
        elif stripped:
            blocks.append({"type": "paragraph", "text": stripped})
        i += 1

    # Append chart tables at the end of blocks if any were extracted
    chart_tables = [t for t in tables if not any(b.get("type") == "table" and b.get("headers") == t["headers"] and b.get("rows") == t["rows"] for b in blocks)]
    for ct in chart_tables:
        blocks.append({"type": "heading", "level": 3, "text": ct["title"]})
        blocks.append({"type": "table", **ct})

    return tables, blocks


def _strip_md(text: str) -> str:
    return re.sub(r"\*\*(.*?)\*\*", r"\1", text).replace("`", "")


def build_pdf_bytes(content: str, title: str = "AI Assistant Report") -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=36, rightMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    story: list[Any] = [
        Paragraph(html.escape(title), styles["Title"]),
        Spacer(1, 10),
    ]

    _, blocks = _extract_tables_and_blocks(content)
    for b in blocks:
        btype = b["type"]
        if btype == "heading":
            style = styles["Heading2"] if b.get("level", 2) <= 2 else styles["Heading3"]
            story.append(Paragraph(html.escape(_strip_md(b["text"])), style))
            story.append(Spacer(1, 4))
        elif btype == "bullet":
            story.append(Paragraph(f"&bull; {html.escape(_strip_md(b['text']))}", styles["BodyText"]))
            story.append(Spacer(1, 3))
        elif btype == "paragraph":
            story.append(Paragraph(html.escape(_strip_md(b["text"])), styles["BodyText"]))
            story.append(Spacer(1, 6))
        elif btype == "table":
            data = [b["headers"]] + b["rows"]
            tbl = Table(data, repeatRows=1)
            tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2563eb")),
                        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("PADDING", (0, 0), (-1, -1), 5),
                    ]
                )
            )
            story.append(tbl)
            story.append(Spacer(1, 10))

    doc.build(story)
    return buf.getvalue()


def build_excel_bytes(content: str, title: str = "AI Assistant Report") -> bytes:
    wb = Workbook()
    tables, blocks = _extract_tables_and_blocks(content)

    header_fill = PatternFill(start_color="2563EB", end_color="2563EB", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF")

    if tables:
        for idx, tbl in enumerate(tables):
            ws = wb.active if idx == 0 else wb.create_sheet()
            ws.title = re.sub(r"[:\\/?*\[\]]", "_", tbl["title"])[:28] or f"Data_{idx + 1}"
            ws.append(tbl["headers"])
            for cell in ws[1]:
                cell.fill = header_fill
                cell.font = header_font
            for row in tbl["rows"]:
                ws.append(row)
            for col in ws.columns:
                max_len = max((len(str(c.value or "")) for c in col), default=10)
                ws.column_dimensions[col[0].column_letter].width = min(max_len + 4, 48)
        summary_ws = wb.create_sheet("Summary")
    else:
        summary_ws = wb.active
        summary_ws.title = "Summary"

    summary_ws.append([title])
    summary_ws["A1"].font = Font(bold=True, size=13)
    for b in blocks:
        if b["type"] in ("heading", "paragraph", "bullet"):
            prefix = "• " if b["type"] == "bullet" else ""
            summary_ws.append([f"{prefix}{_strip_md(b['text'])}"])
    summary_ws.column_dimensions["A"].width = 95
    for row in summary_ws.iter_rows(min_row=1):
        row[0].alignment = Alignment(wrap_text=True, vertical="top")

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def build_word_bytes(content: str, title: str = "AI Assistant Report") -> bytes:
    _, blocks = _extract_tables_and_blocks(content)
    parts: list[str] = [
        "<html xmlns:o='urn:schemas-microsoft-com:office:office' "
        "xmlns:w='urn:schemas-microsoft-com:office:word' "
        "xmlns='http://www.w3.org/TR/REC-html40'>",
        "<head><meta charset='utf-8'><style>"
        "body{font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#0f172a;}"
        "h1{color:#1e3a8a;font-size:18pt;}h2{color:#1d4ed8;font-size:14pt;}h3{font-size:12pt;}"
        "table{border-collapse:collapse;width:100%;margin:10px 0;}"
        "th{background:#2563eb;color:#ffffff;padding:6px 8px;border:1px solid #cbd5e1;text-align:left;}"
        "td{padding:6px 8px;border:1px solid #cbd5e1;}"
        "</style></head><body>",
        f"<h1>{html.escape(title)}</h1>",
    ]

    in_list = False
    for b in blocks:
        btype = b["type"]
        if btype != "bullet" and in_list:
            parts.append("</ul>")
            in_list = False

        if btype == "heading":
            lvl = min(max(b.get("level", 2), 1), 3)
            parts.append(f"<h{lvl}>{html.escape(_strip_md(b['text']))}</h{lvl}>")
        elif btype == "bullet":
            if not in_list:
                parts.append("<ul>")
                in_list = True
            parts.append(f"<li>{html.escape(_strip_md(b['text']))}</li>")
        elif btype == "paragraph":
            parts.append(f"<p>{html.escape(_strip_md(b['text']))}</p>")
        elif btype == "table":
            parts.append("<table><thead><tr>")
            for h in b["headers"]:
                parts.append(f"<th>{html.escape(h)}</th>")
            parts.append("</tr></thead><tbody>")
            for row in b["rows"]:
                parts.append("<tr>")
                for cell in row:
                    parts.append(f"<td>{html.escape(cell)}</td>")
                parts.append("</tr>")
            parts.append("</tbody></table>")

    if in_list:
        parts.append("</ul>")
    parts.append("</body></html>")
    return "".join(parts).encode("utf-8")


def generate_export(content: str, fmt: ExportFormat, title: str = "AI Assistant Report") -> tuple[bytes, str, str]:
    """Return (file_bytes, media_type, filename) for the requested export format."""
    if fmt == "pdf":
        return build_pdf_bytes(content, title), "application/pdf", "assistant-response.pdf"
    if fmt == "excel":
        return (
            build_excel_bytes(content, title),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "assistant-response.xlsx",
        )
    return build_word_bytes(content, title), "application/msword", "assistant-response.doc"
