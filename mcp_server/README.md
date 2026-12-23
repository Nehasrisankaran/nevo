# WorkMate MCP Server

Read-only Model Context Protocol (MCP) server for **WorkMate** PM & Analytics, built with Python `FastMCP`.

## Setup

```bash
cd mcp_server
python -m venv .venv
.venv\Scripts\activate
pip install -e ".[dev]"
```

Copy `.env.example` to `.env` and configure your WorkMate API URL and credentials (or pre-issued Bearer token):

```env
WORKMATE_API_URL=http://localhost:8000/api/v1
WORKMATE_EMAIL=pm@fanamdigital.com
WORKMATE_PASSWORD=your-password
```

## Running

### Local `stdio` (Antigravity, Claude Desktop, Cursor)
```bash
workmate-mcp
```

Example MCP client config (`mcp_config.json`):
```json
{
  "mcpServers": {
    "workmate": {
      "command": "E:\\Projects\\WorkMate\\workmate\\mcp_server\\.venv\\Scripts\\workmate-mcp.exe",
      "env": {
        "WORKMATE_API_URL": "http://localhost:8000/api/v1",
        "WORKMATE_EMAIL": "pm@fanamdigital.com",
        "WORKMATE_PASSWORD": "your-password"
      }
    }
  }
}
```

### Remote `streamable-http`
```bash
workmate-mcp --transport streamable-http --host 127.0.0.1 --port 8100
```

## Testing

```bash
pytest
```
