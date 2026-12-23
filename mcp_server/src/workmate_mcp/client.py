from __future__ import annotations

import asyncio
from contextvars import ContextVar
from typing import Any

import httpx

from workmate_mcp.config import Settings

# Optional per-request Bearer token (populated by Streamable HTTP middleware)
request_bearer_token: ContextVar[str | None] = ContextVar("request_bearer_token", default=None)


class WorkMateAPIError(RuntimeError):
    """Raised when the WorkMate API returns an error or auth cannot be established."""

    def __init__(self, status_code: int, detail: str) -> None:
        self.status_code = status_code
        self.detail = detail
        super().__init__(f"WorkMate API error ({status_code}): {detail}")


class WorkMateClient:
    """Async HTTP client for WorkMate /api/v1 with JWT login and refresh handling."""

    def __init__(
        self,
        settings: Settings,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._settings = settings
        self._access_token: str | None = settings.workmate_access_token
        self._refresh_token: str | None = settings.workmate_refresh_token
        self._org_id: int | None = None
        self._org_id_by_token: dict[str, int] = {}
        self._auth_lock = asyncio.Lock()
        self._http = httpx.AsyncClient(
            base_url=settings.workmate_api_url.rstrip("/"),
            timeout=settings.workmate_timeout,
            transport=transport,
        )

    async def aclose(self) -> None:
        await self._http.aclose()

    async def _ensure_token(self) -> str:
        if self._access_token:
            return self._access_token

        async with self._auth_lock:
            if self._access_token:
                return self._access_token
            await self._login()
            assert self._access_token is not None
            return self._access_token

    async def _login(self) -> None:
        if not self._settings.workmate_email or not self._settings.workmate_password:
            raise WorkMateAPIError(
                401,
                "Missing credentials: set WORKMATE_ACCESS_TOKEN or WORKMATE_EMAIL and WORKMATE_PASSWORD.",
            )

        resp = await self._http.post(
            "/auth/login",
            json={
                "email": self._settings.workmate_email,
                "password": self._settings.workmate_password,
            },
        )
        if resp.status_code >= 400:
            raise WorkMateAPIError(resp.status_code, _extract_error(resp))

        data = resp.json()
        self._access_token = data["access_token"]
        self._refresh_token = data.get("refresh_token")

    async def _refresh_or_login(self) -> str:
        async with self._auth_lock:
            if self._refresh_token:
                resp = await self._http.post(
                    "/auth/refresh",
                    json={"refresh_token": self._refresh_token},
                )
                if resp.status_code < 400:
                    data = resp.json()
                    self._access_token = data["access_token"]
                    self._refresh_token = data.get("refresh_token", self._refresh_token)
                    return self._access_token

            # Refresh unavailable or rejected: fall back to credential login if configured
            if self._settings.workmate_email and self._settings.workmate_password:
                await self._login()
                assert self._access_token is not None
                return self._access_token

            raise WorkMateAPIError(401, "Access token expired and could not be refreshed.")

    async def get(self, path: str, params: dict[str, Any] | None = None) -> Any:
        """Perform an authenticated GET request with automatic 401 token refresh."""
        clean_params = {k: v for k, v in (params or {}).items() if v is not None}
        override_token = request_bearer_token.get()
        token = override_token or await self._ensure_token()

        resp = await self._http.get(
            path,
            params=clean_params,
            headers={"Authorization": f"Bearer {token}"},
        )

        if resp.status_code == 401 and override_token is None:
            token = await self._refresh_or_login()
            resp = await self._http.get(
                path,
                params=clean_params,
                headers={"Authorization": f"Bearer {token}"},
            )

        if resp.status_code >= 400:
            raise WorkMateAPIError(resp.status_code, _extract_error(resp))

        return resp.json()

    async def get_org_id(self) -> int:
        """Resolve and cache the authenticated user's organization_id via /auth/me."""
        override_token = request_bearer_token.get()
        if override_token:
            if override_token in self._org_id_by_token:
                return self._org_id_by_token[override_token]
            me = await self.get("/auth/me")
            org_id = me.get("organization_id")
            if not org_id:
                raise WorkMateAPIError(403, "Authenticated user has no organization_id assigned.")
            self._org_id_by_token[override_token] = int(org_id)
            return int(org_id)

        if self._org_id is not None:
            return self._org_id

        me = await self.get("/auth/me")
        org_id = me.get("organization_id")
        if not org_id:
            raise WorkMateAPIError(403, "Authenticated user has no organization_id assigned.")
        self._org_id = int(org_id)
        return self._org_id


def _extract_error(resp: httpx.Response) -> str:
    try:
        body = resp.json()
        if isinstance(body, dict):
            return str(body.get("detail") or body.get("error") or body)
        return str(body)
    except Exception:
        return resp.text or f"HTTP {resp.status_code}"
