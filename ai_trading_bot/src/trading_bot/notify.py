"""Trade notifications — the "Track every move" part of the feature.

Always logs to stderr; optionally POSTs a JSON payload to a webhook
(Slack-compatible ``{"text": ...}``) when ``NOTIFY_WEBHOOK_URL`` is set.
"""

from __future__ import annotations

import logging

import requests

logger = logging.getLogger("trading_bot.notify")


class Notifier:
    def __init__(self, webhook_url: str | None = None, *, timeout: float = 10.0) -> None:
        self._webhook_url = webhook_url
        self._timeout = timeout

    def notify(self, message: str, **fields: object) -> None:
        detail = " ".join(f"{k}={v}" for k, v in fields.items())
        line = f"{message} {detail}".strip()
        logger.info(line)
        if not self._webhook_url:
            return
        try:
            requests.post(
                self._webhook_url,
                json={"text": f":robot_face: {line}"},
                timeout=self._timeout,
            )
        except requests.RequestException as exc:  # notifications must never break trading
            logger.warning("failed to post notification: %s", exc)
