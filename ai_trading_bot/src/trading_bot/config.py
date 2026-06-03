"""Configuration and the safety model for the agentic trading bot.

The guiding principle (see the product screenshot: "Designed for safety —
your agent trades in a dedicated account separate from the rest of your
portfolio") is that the bot is *safe by default*:

* It runs in ``paper`` mode unless explicitly switched to ``live``.
* Switching to ``live`` requires a second, deliberate opt-in
  (``ALLOW_LIVE_TRADING=true``) so a stray env var can never move real money.
* Every order is bounded by hard risk limits (see :mod:`trading_bot.risk`).

All configuration comes from environment variables so credentials never live
in the repo. See ``.env.example`` for the full list.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field

# Alpaca is used as the broker because the *same* code path trades both paper
# and live accounts — only the base URL changes. That keeps the live path
# honest: what you tested on paper is exactly what runs live.
PAPER_BASE_URL = "https://paper-api.alpaca.markets"
LIVE_BASE_URL = "https://api.alpaca.markets"
DATA_BASE_URL = "https://data.alpaca.markets"


class ConfigError(RuntimeError):
    """Raised when the environment is misconfigured or unsafe to start."""


def _as_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _as_float(value: str | None, default: float) -> float:
    if value is None or value.strip() == "":
        return default
    try:
        return float(value)
    except ValueError as exc:  # pragma: no cover - defensive
        raise ConfigError(f"Expected a number, got {value!r}") from exc


def _as_symbol_set(value: str | None) -> frozenset[str]:
    if not value:
        return frozenset()
    return frozenset(s.strip().upper() for s in value.split(",") if s.strip())


@dataclass(frozen=True)
class RiskLimits:
    """Hard ceilings applied to every order before it reaches the broker."""

    max_order_notional: float = 1_000.0
    max_position_notional: float = 5_000.0
    max_open_orders: int = 10
    # When non-empty, orders are only allowed for symbols in this set.
    symbol_allowlist: frozenset[str] = field(default_factory=frozenset)

    @classmethod
    def from_env(cls) -> "RiskLimits":
        return cls(
            max_order_notional=_as_float(
                os.getenv("MAX_ORDER_NOTIONAL"), 1_000.0
            ),
            max_position_notional=_as_float(
                os.getenv("MAX_POSITION_NOTIONAL"), 5_000.0
            ),
            max_open_orders=int(_as_float(os.getenv("MAX_OPEN_ORDERS"), 10)),
            symbol_allowlist=_as_symbol_set(os.getenv("SYMBOL_ALLOWLIST")),
        )


@dataclass(frozen=True)
class Config:
    api_key: str
    api_secret: str
    mode: str  # "paper" or "live"
    allow_live_trading: bool
    risk: RiskLimits
    notify_webhook_url: str | None = None

    @property
    def is_live(self) -> bool:
        return self.mode == "live"

    @property
    def trading_base_url(self) -> str:
        return LIVE_BASE_URL if self.is_live else PAPER_BASE_URL

    @property
    def data_base_url(self) -> str:
        return DATA_BASE_URL

    @classmethod
    def from_env(cls) -> "Config":
        api_key = os.getenv("ALPACA_API_KEY", "")
        api_secret = os.getenv("ALPACA_API_SECRET", "")
        if not api_key or not api_secret:
            raise ConfigError(
                "ALPACA_API_KEY and ALPACA_API_SECRET must be set. "
                "Use a dedicated, separate account for the bot."
            )

        mode = os.getenv("TRADING_MODE", "paper").strip().lower()
        if mode not in {"paper", "live"}:
            raise ConfigError(
                f"TRADING_MODE must be 'paper' or 'live', got {mode!r}"
            )

        allow_live = _as_bool(os.getenv("ALLOW_LIVE_TRADING"), default=False)

        # The two-key safety interlock: even if someone sets TRADING_MODE=live,
        # nothing moves until ALLOW_LIVE_TRADING is *also* explicitly true.
        if mode == "live" and not allow_live:
            raise ConfigError(
                "Refusing to start in live mode without an explicit opt-in. "
                "Set ALLOW_LIVE_TRADING=true to confirm you intend to trade "
                "real money with real risk."
            )

        return cls(
            api_key=api_key,
            api_secret=api_secret,
            mode=mode,
            allow_live_trading=allow_live,
            risk=RiskLimits.from_env(),
            notify_webhook_url=os.getenv("NOTIFY_WEBHOOK_URL") or None,
        )
