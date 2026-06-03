import pytest

from trading_bot.config import Config, ConfigError


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    for key in [
        "ALPACA_API_KEY", "ALPACA_API_SECRET", "TRADING_MODE",
        "ALLOW_LIVE_TRADING", "MAX_ORDER_NOTIONAL", "SYMBOL_ALLOWLIST",
        "NOTIFY_WEBHOOK_URL",
    ]:
        monkeypatch.delenv(key, raising=False)


def _set_creds(monkeypatch):
    monkeypatch.setenv("ALPACA_API_KEY", "key")
    monkeypatch.setenv("ALPACA_API_SECRET", "secret")


def test_requires_credentials(monkeypatch):
    with pytest.raises(ConfigError):
        Config.from_env()


def test_defaults_to_paper(monkeypatch):
    _set_creds(monkeypatch)
    config = Config.from_env()
    assert config.mode == "paper"
    assert not config.is_live
    assert "paper" in config.trading_base_url


def test_live_requires_explicit_optin(monkeypatch):
    _set_creds(monkeypatch)
    monkeypatch.setenv("TRADING_MODE", "live")
    # Without ALLOW_LIVE_TRADING the bot must refuse to start.
    with pytest.raises(ConfigError):
        Config.from_env()


def test_live_with_optin_starts(monkeypatch):
    _set_creds(monkeypatch)
    monkeypatch.setenv("TRADING_MODE", "live")
    monkeypatch.setenv("ALLOW_LIVE_TRADING", "true")
    config = Config.from_env()
    assert config.is_live
    assert config.trading_base_url.endswith("api.alpaca.markets")
    assert "paper" not in config.trading_base_url


def test_invalid_mode_rejected(monkeypatch):
    _set_creds(monkeypatch)
    monkeypatch.setenv("TRADING_MODE", "casino")
    with pytest.raises(ConfigError):
        Config.from_env()


def test_risk_limits_from_env(monkeypatch):
    _set_creds(monkeypatch)
    monkeypatch.setenv("MAX_ORDER_NOTIONAL", "250")
    monkeypatch.setenv("SYMBOL_ALLOWLIST", "aapl, msft ,nvda")
    config = Config.from_env()
    assert config.risk.max_order_notional == 250.0
    assert config.risk.symbol_allowlist == frozenset({"AAPL", "MSFT", "NVDA"})
