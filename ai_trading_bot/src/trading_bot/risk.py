"""Pre-trade risk checks — the last line of defense before an order is sent.

Every order, paper or live, passes through :func:`check_order`. The checks are
pure functions of the order plus a snapshot of account state, so they are fully
unit-testable without touching the broker.
"""

from __future__ import annotations

from dataclasses import dataclass

from .config import RiskLimits


@dataclass(frozen=True)
class OrderRequest:
    symbol: str
    side: str  # "buy" or "sell"
    notional: float  # estimated dollar value of the order


@dataclass(frozen=True)
class AccountSnapshot:
    buying_power: float
    open_order_count: int
    # symbol -> current absolute position value in dollars
    position_notional: dict[str, float]


@dataclass(frozen=True)
class RiskDecision:
    approved: bool
    reasons: tuple[str, ...]

    @property
    def message(self) -> str:
        return "; ".join(self.reasons) if self.reasons else "approved"


def check_order(
    order: OrderRequest,
    account: AccountSnapshot,
    limits: RiskLimits,
) -> RiskDecision:
    """Return a :class:`RiskDecision`. ``approved`` is True only if every check passes."""
    reasons: list[str] = []
    symbol = order.symbol.upper()

    if order.side not in {"buy", "sell"}:
        reasons.append(f"invalid side {order.side!r}")

    if order.notional <= 0:
        reasons.append("order notional must be positive")

    if limits.symbol_allowlist and symbol not in limits.symbol_allowlist:
        reasons.append(
            f"{symbol} is not in the symbol allowlist "
            f"({', '.join(sorted(limits.symbol_allowlist))})"
        )

    if order.notional > limits.max_order_notional:
        reasons.append(
            f"order notional ${order.notional:,.2f} exceeds per-order cap "
            f"${limits.max_order_notional:,.2f}"
        )

    if account.open_order_count >= limits.max_open_orders:
        reasons.append(
            f"{account.open_order_count} open orders at or above cap "
            f"{limits.max_open_orders}"
        )

    # A buy must fit within remaining buying power and within the per-position cap.
    if order.side == "buy":
        if order.notional > account.buying_power:
            reasons.append(
                f"order notional ${order.notional:,.2f} exceeds buying power "
                f"${account.buying_power:,.2f}"
            )
        projected = account.position_notional.get(symbol, 0.0) + order.notional
        if projected > limits.max_position_notional:
            reasons.append(
                f"projected position ${projected:,.2f} in {symbol} exceeds "
                f"per-position cap ${limits.max_position_notional:,.2f}"
            )

    return RiskDecision(approved=not reasons, reasons=tuple(reasons))
