import pytest

from trading_bot.config import RiskLimits
from trading_bot.risk import AccountSnapshot, OrderRequest, check_order


@pytest.fixture
def limits():
    return RiskLimits(
        max_order_notional=1_000.0,
        max_position_notional=5_000.0,
        max_open_orders=10,
        symbol_allowlist=frozenset({"AAPL", "MSFT"}),
    )


@pytest.fixture
def account():
    return AccountSnapshot(
        buying_power=10_000.0,
        open_order_count=0,
        position_notional={"AAPL": 1_000.0},
    )


def test_approves_valid_order(limits, account):
    decision = check_order(
        OrderRequest("AAPL", "buy", 500.0), account, limits
    )
    assert decision.approved
    assert decision.message == "approved"


def test_rejects_symbol_not_in_allowlist(limits, account):
    decision = check_order(
        OrderRequest("TSLA", "buy", 100.0), account, limits
    )
    assert not decision.approved
    assert "allowlist" in decision.message


def test_rejects_over_per_order_cap(limits, account):
    decision = check_order(
        OrderRequest("AAPL", "buy", 1_500.0), account, limits
    )
    assert not decision.approved
    assert "per-order cap" in decision.message


def test_rejects_over_position_cap(limits, account):
    # Existing 1_000 + 4_500 = 5_500 > 5_000 cap.
    decision = check_order(
        OrderRequest("AAPL", "buy", 4_500.0), account, limits
    )
    assert not decision.approved
    assert "per-position cap" in decision.message


def test_rejects_over_buying_power(limits):
    account = AccountSnapshot(
        buying_power=100.0, open_order_count=0, position_notional={}
    )
    decision = check_order(
        OrderRequest("AAPL", "buy", 500.0), account, limits
    )
    assert not decision.approved
    assert "buying power" in decision.message


def test_rejects_too_many_open_orders(limits):
    account = AccountSnapshot(
        buying_power=10_000.0, open_order_count=10, position_notional={}
    )
    decision = check_order(
        OrderRequest("AAPL", "buy", 100.0), account, limits
    )
    assert not decision.approved
    assert "open orders" in decision.message


def test_rejects_nonpositive_notional(limits, account):
    decision = check_order(
        OrderRequest("AAPL", "buy", 0.0), account, limits
    )
    assert not decision.approved


def test_rejects_invalid_side(limits, account):
    decision = check_order(
        OrderRequest("AAPL", "hodl", 100.0), account, limits
    )
    assert not decision.approved


def test_sell_ignores_buying_power_and_position_cap(limits):
    account = AccountSnapshot(
        buying_power=0.0, open_order_count=0, position_notional={"AAPL": 9_000.0}
    )
    decision = check_order(
        OrderRequest("AAPL", "sell", 500.0), account, limits
    )
    assert decision.approved


def test_empty_allowlist_allows_any_symbol():
    limits = RiskLimits(symbol_allowlist=frozenset())
    account = AccountSnapshot(
        buying_power=10_000.0, open_order_count=0, position_notional={}
    )
    decision = check_order(
        OrderRequest("NVDA", "buy", 100.0), account, limits
    )
    assert decision.approved
