"""MCP server exposing the trading bot's tools.

This is the "Connect an AI agent to our MCP so it can analyze the markets and
trade" surface from the product screenshot. Any MCP-capable agent (Claude,
etc.) can connect over stdio and call these tools.

Tools:
    get_account     - account summary + whether running paper or live
    get_positions   - current open positions
    get_quote       - latest trade price for a symbol
    analyze         - technical-analysis signal (SMA crossover + RSI)
    place_order     - submit an order (guardrailed; estimates notional first)
    cancel_order    - cancel an open order
    list_orders     - list recent orders

Run:  python -m trading_bot.server
"""

from __future__ import annotations

import logging

from mcp.server.fastmcp import FastMCP

from .analysis import summarize
from .broker import AlpacaBroker, BrokerError
from .config import Config, ConfigError
from .notify import Notifier
from .risk import AccountSnapshot, OrderRequest, check_order

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("trading_bot.server")

mcp = FastMCP("ai-trading-bot")

# Lazily initialized so the module can be imported (e.g. by tests) without a
# fully configured environment.
_config: Config | None = None
_broker: AlpacaBroker | None = None
_notifier: Notifier | None = None


def _ensure() -> tuple[Config, AlpacaBroker, Notifier]:
    global _config, _broker, _notifier
    if _config is None:
        _config = Config.from_env()
        _broker = AlpacaBroker(_config)
        _notifier = Notifier(_config.notify_webhook_url)
        logger.info(
            "trading bot initialized in %s mode", _config.mode.upper()
        )
    assert _broker is not None and _notifier is not None
    return _config, _broker, _notifier


def _account_snapshot(broker: AlpacaBroker) -> AccountSnapshot:
    account = broker.get_account()
    positions = broker.get_positions()
    open_orders = broker.get_orders(status="open", limit=500)
    position_notional = {
        p["symbol"].upper(): abs(float(p.get("market_value", 0.0)))
        for p in positions
    }
    return AccountSnapshot(
        buying_power=float(account.get("buying_power", 0.0)),
        open_order_count=len(open_orders),
        position_notional=position_notional,
    )


@mcp.tool()
def get_account() -> dict:
    """Return account summary, including whether the bot is paper or live."""
    config, broker, _ = _ensure()
    account = broker.get_account()
    return {
        "mode": config.mode,
        "is_live": config.is_live,
        "account_number": account.get("account_number"),
        "status": account.get("status"),
        "buying_power": account.get("buying_power"),
        "cash": account.get("cash"),
        "portfolio_value": account.get("portfolio_value"),
        "risk_limits": {
            "max_order_notional": config.risk.max_order_notional,
            "max_position_notional": config.risk.max_position_notional,
            "max_open_orders": config.risk.max_open_orders,
            "symbol_allowlist": sorted(config.risk.symbol_allowlist),
        },
    }


@mcp.tool()
def get_positions() -> list[dict]:
    """Return current open positions."""
    _, broker, _ = _ensure()
    return [
        {
            "symbol": p.get("symbol"),
            "qty": p.get("qty"),
            "side": p.get("side"),
            "market_value": p.get("market_value"),
            "unrealized_pl": p.get("unrealized_pl"),
            "avg_entry_price": p.get("avg_entry_price"),
        }
        for p in broker.get_positions()
    ]


@mcp.tool()
def get_quote(symbol: str) -> dict:
    """Return the latest trade price for ``symbol``."""
    _, broker, _ = _ensure()
    trade = broker.get_latest_trade(symbol)
    return {
        "symbol": symbol.upper(),
        "price": trade.get("p"),
        "timestamp": trade.get("t"),
    }


@mcp.tool()
def analyze(
    symbol: str,
    timeframe: str = "1Day",
    lookback: int = 100,
    fast: int = 20,
    slow: int = 50,
) -> dict:
    """Run technical analysis and return a buy/sell/hold signal with rationale."""
    _, broker, _ = _ensure()
    prices = broker.get_closing_prices(symbol, timeframe, lookback)
    signal = summarize(symbol.upper(), prices, fast=fast, slow=slow)
    return signal.as_dict()


@mcp.tool()
def place_order(
    symbol: str,
    side: str,
    notional: float | None = None,
    qty: float | None = None,
    order_type: str = "market",
    limit_price: float | None = None,
    time_in_force: str = "day",
) -> dict:
    """Submit an order after passing all pre-trade risk checks.

    Provide either ``notional`` (dollar amount) or ``qty`` (share count).
    The order is validated against per-order/per-position caps, the symbol
    allowlist, buying power, and the open-order limit before it is sent.
    """
    config, broker, notifier = _ensure()
    symbol = symbol.upper()
    side = side.lower()

    if (notional is None) == (qty is None):
        return {"status": "rejected", "reason": "provide exactly one of notional or qty"}

    # Estimate dollar value so risk checks work for both notional and qty orders.
    if notional is not None:
        est_notional = float(notional)
    else:
        trade = broker.get_latest_trade(symbol)
        price = float(trade.get("p") or 0.0)
        if price <= 0:
            return {"status": "rejected", "reason": f"could not price {symbol}"}
        est_notional = price * float(qty)

    decision = check_order(
        OrderRequest(symbol=symbol, side=side, notional=est_notional),
        _account_snapshot(broker),
        config.risk,
    )
    if not decision.approved:
        notifier.notify(
            "ORDER REJECTED", symbol=symbol, side=side,
            notional=round(est_notional, 2), reason=decision.message,
        )
        return {"status": "rejected", "reason": decision.message}

    payload: dict = {
        "symbol": symbol,
        "side": side,
        "type": order_type,
        "time_in_force": time_in_force,
    }
    if notional is not None:
        payload["notional"] = str(notional)
    else:
        payload["qty"] = str(qty)
    if limit_price is not None:
        payload["limit_price"] = str(limit_price)

    try:
        order = broker.submit_order(payload)
    except BrokerError as exc:
        notifier.notify("ORDER ERROR", symbol=symbol, side=side, error=str(exc))
        return {"status": "error", "reason": str(exc)}

    notifier.notify(
        "ORDER PLACED", mode=config.mode, symbol=symbol, side=side,
        est_notional=round(est_notional, 2), order_id=order.get("id"),
    )
    return {
        "status": "submitted",
        "mode": config.mode,
        "order_id": order.get("id"),
        "symbol": order.get("symbol"),
        "side": order.get("side"),
        "qty": order.get("qty"),
        "notional": order.get("notional"),
        "order_status": order.get("status"),
    }


@mcp.tool()
def cancel_order(order_id: str) -> dict:
    """Cancel an open order by id."""
    _, broker, notifier = _ensure()
    try:
        broker.cancel_order(order_id)
    except BrokerError as exc:
        return {"status": "error", "reason": str(exc)}
    notifier.notify("ORDER CANCELED", order_id=order_id)
    return {"status": "canceled", "order_id": order_id}


@mcp.tool()
def list_orders(status: str = "open", limit: int = 50) -> list[dict]:
    """List recent orders (status: open, closed, or all)."""
    _, broker, _ = _ensure()
    return [
        {
            "id": o.get("id"),
            "symbol": o.get("symbol"),
            "side": o.get("side"),
            "qty": o.get("qty"),
            "notional": o.get("notional"),
            "type": o.get("type"),
            "status": o.get("status"),
            "submitted_at": o.get("submitted_at"),
        }
        for o in broker.get_orders(status=status, limit=limit)
    ]


def main() -> None:
    try:
        _ensure()
    except ConfigError as exc:
        # Fail loudly and clearly on misconfiguration rather than starting in
        # an unsafe or broken state.
        raise SystemExit(f"Configuration error: {exc}") from exc
    mcp.run()


if __name__ == "__main__":
    main()
