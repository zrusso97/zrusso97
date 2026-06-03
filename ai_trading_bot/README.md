# AI Trading Bot (Agentic Trading via MCP)

> Connect an AI agent to this MCP server so it can analyze the markets and trade —
> **safe by default**, with a dedicated account and hard risk guardrails.

This implements the "agentic trading" feature: an [MCP](https://modelcontextprotocol.io)
server that exposes trading tools any MCP-capable agent (Claude, etc.) can call to
analyze markets and place trades. It maps directly to the three product pillars:

| Pillar | How it's implemented |
| --- | --- |
| **Let your agent trade** | MCP server (`trading_bot.server`) exposing `analyze`, `place_order`, `get_quote`, … |
| **Designed for safety** | Paper-by-default, two-step live interlock, per-order/per-position caps, symbol allowlist |
| **Track every move** | Every order logs + optionally posts to a webhook (`trading_bot.notify`) |

The broker is [Alpaca](https://alpaca.markets) — the **same code path** trades both paper
and live accounts; only the base URL changes, so what you test on paper is exactly what runs live.

## Tools exposed

| Tool | Description |
| --- | --- |
| `get_account` | Account summary + whether running paper or live + active risk limits |
| `get_positions` | Current open positions |
| `get_quote(symbol)` | Latest trade price |
| `analyze(symbol, …)` | Technical-analysis signal (SMA crossover + RSI) with rationale |
| `place_order(symbol, side, notional|qty, …)` | Submit an order — **only after passing all risk checks** |
| `cancel_order(order_id)` | Cancel an open order |
| `list_orders(status)` | List recent orders |

## Safety model

1. **Paper by default.** `TRADING_MODE` defaults to `paper`. No real money moves.
2. **Two-step live interlock.** Live trading requires **both** `TRADING_MODE=live`
   **and** `ALLOW_LIVE_TRADING=true`. A single stray env var can never move real money.
3. **Pre-trade risk checks** on *every* order (`trading_bot.risk`):
   - per-order notional cap (`MAX_ORDER_NOTIONAL`)
   - per-symbol exposure cap (`MAX_POSITION_NOTIONAL`)
   - max simultaneous open orders (`MAX_OPEN_ORDERS`)
   - optional symbol allowlist (`SYMBOL_ALLOWLIST`)
   - buying-power check on buys
4. **Dedicated account.** Use API keys for a separate account so the bot is isolated
   from the rest of your portfolio.

> ⚠️ **Live trading risks real money.** Test thoroughly on paper first. This software is
> provided as-is with no warranty; you are responsible for any trades it places.

## Setup

```bash
cd ai_trading_bot
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt        # or: pip install -e ".[dev]"
cp .env.example .env                    # then fill in your Alpaca keys
```

## Run the MCP server

```bash
export $(grep -v '^#' .env | xargs)     # load config
python -m trading_bot.server            # serves over stdio
```

### Connect from Claude Desktop / any MCP client

```json
{
  "mcpServers": {
    "ai-trading-bot": {
      "command": "python",
      "args": ["-m", "trading_bot.server"],
      "env": {
        "ALPACA_API_KEY": "…",
        "ALPACA_API_SECRET": "…",
        "TRADING_MODE": "paper"
      }
    }
  }
}
```

## Going live (deliberately)

```bash
export TRADING_MODE=live
export ALLOW_LIVE_TRADING=true          # required second opt-in
export MAX_ORDER_NOTIONAL=500           # keep caps tight to start
python -m trading_bot.server
```

## Tests

```bash
pip install pytest
PYTHONPATH=src pytest -q
```

Core analysis, risk, and config logic are pure and fully unit-tested with no network access.

## Project layout

```
ai_trading_bot/
├── src/trading_bot/
│   ├── config.py      # env config + safety interlock
│   ├── analysis.py    # SMA / RSI / signal (pure)
│   ├── risk.py        # pre-trade guardrails (pure)
│   ├── broker.py      # Alpaca REST client
│   ├── notify.py      # trade notifications
│   └── server.py      # MCP server (entrypoint)
└── tests/
```
