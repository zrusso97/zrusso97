"""Thin Alpaca REST client.

Wraps only the endpoints the bot needs. Network access is isolated here so the
analysis and risk layers stay pure and testable.
"""

from __future__ import annotations

from typing import Any

import requests

from .config import Config


class BrokerError(RuntimeError):
    pass


class AlpacaBroker:
    def __init__(self, config: Config, *, timeout: float = 15.0) -> None:
        self._config = config
        self._timeout = timeout
        self._session = requests.Session()
        self._session.headers.update(
            {
                "APCA-API-KEY-ID": config.api_key,
                "APCA-API-SECRET-KEY": config.api_secret,
            }
        )

    # -- internal helpers -------------------------------------------------
    def _trading(self, method: str, path: str, **kwargs: Any) -> Any:
        return self._request(method, self._config.trading_base_url + path, **kwargs)

    def _data(self, method: str, path: str, **kwargs: Any) -> Any:
        return self._request(method, self._config.data_base_url + path, **kwargs)

    def _request(self, method: str, url: str, **kwargs: Any) -> Any:
        try:
            resp = self._session.request(
                method, url, timeout=self._timeout, **kwargs
            )
        except requests.RequestException as exc:
            raise BrokerError(f"network error calling {url}: {exc}") from exc
        if resp.status_code >= 400:
            raise BrokerError(
                f"{method} {url} -> {resp.status_code}: {resp.text[:500]}"
            )
        if resp.text:
            return resp.json()
        return None

    # -- account ----------------------------------------------------------
    def get_account(self) -> dict:
        return self._trading("GET", "/v2/account")

    def get_positions(self) -> list[dict]:
        return self._trading("GET", "/v2/positions") or []

    def get_orders(self, status: str = "open", limit: int = 50) -> list[dict]:
        return (
            self._trading(
                "GET", "/v2/orders", params={"status": status, "limit": limit}
            )
            or []
        )

    def cancel_order(self, order_id: str) -> None:
        self._trading("DELETE", f"/v2/orders/{order_id}")

    def submit_order(self, payload: dict) -> dict:
        return self._trading("POST", "/v2/orders", json=payload)

    # -- market data ------------------------------------------------------
    def get_latest_trade(self, symbol: str) -> dict:
        data = self._data(
            "GET", f"/v2/stocks/{symbol.upper()}/trades/latest"
        )
        return data.get("trade", {}) if data else {}

    def get_bars(
        self, symbol: str, timeframe: str = "1Day", limit: int = 100
    ) -> list[dict]:
        data = self._data(
            "GET",
            f"/v2/stocks/{symbol.upper()}/bars",
            params={"timeframe": timeframe, "limit": limit},
        )
        return data.get("bars", []) if data else []

    def get_closing_prices(
        self, symbol: str, timeframe: str = "1Day", limit: int = 100
    ) -> list[float]:
        return [float(bar["c"]) for bar in self.get_bars(symbol, timeframe, limit)]
