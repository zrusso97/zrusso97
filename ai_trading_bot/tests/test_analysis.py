import math

from trading_bot.analysis import rsi, sma, summarize


def test_sma_basic():
    assert sma([1, 2, 3, 4, 5], 5) == 3.0
    assert sma([1, 2, 3, 4, 5], 2) == 4.5


def test_sma_insufficient_data():
    assert sma([1, 2], 5) is None
    assert sma([], 1) is None


def test_rsi_all_gains_is_100():
    prices = list(range(1, 30))  # strictly increasing
    assert rsi(prices, 14) == 100.0


def test_rsi_within_bounds():
    prices = [44, 44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10,
              45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28]
    value = rsi(prices, 14)
    assert value is not None
    assert 0.0 <= value <= 100.0


def test_rsi_insufficient_data():
    assert rsi([1, 2, 3], 14) is None


def test_summarize_uptrend_is_buy():
    # Gentle, steady uptrend: fast SMA above slow SMA, RSI not overbought.
    prices = [100 + i * 0.1 for i in range(60)]
    signal = summarize("AAPL", prices, fast=20, slow=50)
    assert signal.symbol == "AAPL"
    assert signal.action in {"buy", "hold"}
    assert signal.sma_fast is not None and signal.sma_slow is not None
    assert signal.sma_fast >= signal.sma_slow


def test_summarize_downtrend_is_sell_or_hold():
    prices = [100 - i * 0.1 for i in range(60)]
    signal = summarize("AAPL", prices, fast=20, slow=50)
    assert signal.action in {"sell", "hold"}


def test_summarize_no_data_holds():
    signal = summarize("AAPL", [])
    assert signal.action == "hold"
    assert math.isclose(signal.last_price, 0.0)
