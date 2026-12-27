from unittest.mock import MagicMock, patch

import pytest

from tools.mgeko_daily_telegram_digest import send_via_gas_relay


def _mock_response(status_code: int, json_body=None, text: str = ""):
    resp = MagicMock()
    resp.status_code = status_code
    resp.text = text
    if json_body is None:
        resp.json.side_effect = ValueError("No JSON")
    else:
        resp.json.return_value = json_body
    return resp


def test_send_via_gas_relay_success():
    mock_resp = _mock_response(
        200, {"status": "success", "data": {"sent": 2, "total": 2}}
    )
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=mock_resp):
        send_via_gas_relay(["msg1", "msg2"], "https://example.test/exec", "secret")


def test_send_via_gas_relay_raises_on_error_status():
    mock_resp = _mock_response(
        200, {"status": "error", "message": "Telegram API error (HTTP 401): Unauthorized"}
    )
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=mock_resp):
        with pytest.raises(RuntimeError, match="non-success"):
            send_via_gas_relay(["msg1"], "https://example.test/exec", "secret")


def test_send_via_gas_relay_raises_on_non_success_ok_status():
    mock_resp = _mock_response(200, {"status": "ok"})
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=mock_resp):
        with pytest.raises(RuntimeError, match="non-success"):
            send_via_gas_relay(["msg1"], "https://example.test/exec", "secret")


def test_send_via_gas_relay_raises_on_partial_sent_count():
    mock_resp = _mock_response(
        200, {"status": "success", "data": {"sent": 1, "total": 2}}
    )
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=mock_resp):
        with pytest.raises(RuntimeError, match="sent count mismatch"):
            send_via_gas_relay(["msg1", "msg2"], "https://example.test/exec", "secret")


def test_send_via_gas_relay_raises_on_http_500():
    mock_resp = _mock_response(500, None, text="Internal Server Error")
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=mock_resp):
        with pytest.raises(RuntimeError, match="HTTP 500"):
            send_via_gas_relay(["msg1"], "https://example.test/exec", "secret")
