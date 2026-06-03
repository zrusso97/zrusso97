"""Pure, dependency-free technical analysis.

These functions take plain lists of prices so they can be unit-tested without
any network or broker access. The MCP ``analyze`` tool wires real bars into
:func:`summarize`.
"""

from __future__ import annotations

from dataclasses import dataclass


def sma(prices: list[float], period: int) -> float | None:
    """Simple moving average of the last ``period`` prices."""
    if period <= 0 or len(prices) < period:
        return None
    window = prices[-period:]
    return sum(window) / period


def rsi(prices: list[float], period: int = 14) -> float | None:
    """Relative Strength Index using Wilder's smoothing.

    Returns a value in [0, 100], or ``None`` if there isn't enough data.
    """
    if period <= 0 or len(prices) <= period:
        return None

    gains = 0.0
    losses = 0.0
    # Seed averages from the first ``period`` changes.
    for i in range(1, period + 1):
        change = prices[i] - prices[i - 1]
        if change >= 0:
            gains += change
        else:
            losses -= change
    avg_gain = gains / period
    avg_loss = losses / period

    # Wilder's smoothing over the remaining changes.
    for i in range(period + 1, len(prices)):
        change = prices[i] - prices[i - 1]
        gain = max(change, 0.0)
        loss = max(-change, 0.0)
        avg_gain = (avg_gain * (period - 1) + gain) / period
        avg_loss = (avg_loss * (period - 1) + loss) / period

    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return 100.0 - (100.0 / (1.0 + rs))


@dataclass(frozen=True)
class Signal:
    symbol: str
    last_price: float
    sma_fast: float | None
    sma_slow: float | None
    rsi: float | None
    action: str  # "buy", "sell", or "hold"
    rationale: str

    def as_dict(self) -> dict:
        return {
            "symbol": self.symbol,
            "last_price": self.last_price,
            "sma_fast": self.sma_fast,
            "sma_slow": self.sma_slow,
            "rsi": self.rsi,
            "action": self.action,
            "rationale": self.rationale,
        }


def summarize(
    symbol: str,
    prices: list[float],
    fast: int = 20,
    slow: int = 50,
    rsi_period: int = 14,
    rsi_overbought: float = 70.0,
    rsi_oversold: float = 30.0,
) -> Signal:
    """Combine SMA crossover and RSI into a single, explainable signal.

    The strategy is intentionally simple and transparent so the agent (and the
    human watching it) can reason about every trade:

    * Bullish bias when fast SMA is above slow SMA.
    * RSI confirms / vetoes: oversold strengthens a buy, overbought a sell.
    """
    if not prices:
        return Signal(symbol, 0.0, None, None, None, "hold", "No price data.")

    last_price = prices[-1]
    sma_fast = sma(prices, fast)
    sma_slow = sma(prices, slow)
    rsi_value = rsi(prices, rsi_period)

    action = "hold"
    reasons: list[str] = []

    if sma_fast is not None and sma_slow is not None:
        if sma_fast > sma_slow:
            action = "buy"
            reasons.append(
                f"fast SMA({fast})={sma_fast:.2f} above slow SMA({slow})={sma_slow:.2f} (uptrend)"
            )
        elif sma_fast < sma_slow:
            action = "sell"
            reasons.append(
                f"fast SMA({fast})={sma_fast:.2f} below slow SMA({slow})={sma_slow:.2f} (downtrend)"
            )
    else:
        reasons.append("not enough history for SMA crossover")

    if rsi_value is not None:
        if rsi_value >= rsi_overbought:
            reasons.append(f"RSI={rsi_value:.1f} overbought")
            # Overbought vetoes a buy.
            if action == "buy":
                action = "hold"
        elif rsi_value <= rsi_oversold:
            reasons.append(f"RSI={rsi_value:.1f} oversold")
            # Oversold vetoes a sell.
            if action == "sell":
                action = "hold"

    rationale = "; ".join(reasons) if reasons else "no clear signal"
    return Signal(
        symbol=symbol,
        last_price=last_price,
        sma_fast=sma_fast,
        sma_slow=sma_slow,
        rsi=rsi_value,
        action=action,
        rationale=rationale,
    )
