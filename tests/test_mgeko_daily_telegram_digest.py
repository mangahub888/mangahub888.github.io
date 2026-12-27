from unittest.mock import MagicMock, patch

import pytest
import requests

from tools.mgeko_daily_telegram_digest import (
    MAX_CAPTION_CHARS,
    MAX_RETRY_AFTER_SECONDS,
    build_digest_items,
    build_item_caption,
    dedupe_new_items,
    filter_and_sort_books,
    send_direct_telegram_items,
    send_via_gas_relay,
    send_via_gas_relay_items,
)


def _mock_response(status_code: int, json_body=None, text: str = ""):
    resp = MagicMock()
    resp.status_code = status_code
    resp.text = text
    if json_body is None:
        resp.json.side_effect = ValueError("No JSON")
    else:
        resp.json.return_value = json_body
    return resp


def test_filter_and_dedupe_preserve_cover():
    books = filter_and_sort_books(
        [
            {"slug": "a", "title": "Alpha", "ch": "12", "when": "1h", "cover": " https://img/a.jpg "},
            {"slug": "b", "title": "Beta", "ch": "5", "when": "2h"},
        ],
        hours=24,
        max_chapters=34,
    )
    assert books[0]["cover"] == "https://img/a.jpg"
    assert books[1]["cover"] == ""

    new_items = dedupe_new_items(
        [
            {"slug": "n1", "title": "New One", "kind": "Manhwa", "cover": "https://img/n1.jpg"},
            {"slug": "n1", "title": "Dup", "kind": "Manhwa", "cover": "https://img/dup.jpg"},
        ]
    )
    assert len(new_items) == 1
    assert new_items[0]["cover"] == "https://img/n1.jpg"


def test_build_item_caption_and_digest_items():
    cap = build_item_caption("My Title", "12", "3h", "https://www.mgeko.cc/manga/my-title/")
    assert cap == "My Title\nตอนที่ 12 (3h)\nhttps://www.mgeko.cc/manga/my-title/"

    cap_no_when = build_item_caption("My Title", "12", "", "https://www.mgeko.cc/manga/my-title/")
    assert cap_no_when == "My Title\nตอนที่ 12\nhttps://www.mgeko.cc/manga/my-title/"

    long_title = "X" * 1200
    url = "https://www.mgeko.cc/manga/long-title/"
    truncated = build_item_caption(long_title, "5", "10m", url)
    assert len(truncated) <= MAX_CAPTION_CHARS
    assert "ตอนที่ 5 (10m)" in truncated
    assert url in truncated

    items = build_digest_items(
        books=[{"slug": "a", "title": "Alpha", "ch": "1", "when": "5m", "cover": "https://img/a.jpg"}],
        new_items=[{"slug": "n1", "title": "New One", "kind": "Manga", "cover": "https://img/n1.jpg"}],
        include_new=True,
    )
    assert len(items) == 2
    assert items[0]["photo"] == "https://img/a.jpg"
    assert items[0]["caption"].startswith("Alpha\nตอนที่ 1 (5m)\n")
    assert items[1]["photo"] == "https://img/n1.jpg"
    assert items[1]["caption"] == "New One [Manga]\nhttps://www.mgeko.cc/manga/n1/"


def test_send_via_gas_relay_items_per_item_delay_and_counts():
    items = [
        {"photo": "https://img/1.jpg", "caption": "One"},
        {"photo": "https://img/2.jpg", "caption": "Two"},
    ]
    responses = [
        _mock_response(200, {"status": "success", "data": {"sent": 1, "total": 1, "photos": 1, "fallbacks": 0}}),
        _mock_response(200, {"status": "success", "data": {"sent": 1, "total": 1, "photos": 0, "fallbacks": 1}}),
    ]
    with patch("tools.mgeko_daily_telegram_digest.requests.post", side_effect=responses) as mock_post, \
         patch("tools.mgeko_daily_telegram_digest.time.sleep") as mock_sleep:
        stats = send_via_gas_relay_items(items, "https://example.test/exec", "secret", delay_seconds=3.1)

    assert stats == {"sent": 2, "photos": 1, "fallbacks": 1}
    assert mock_post.call_count == 2
    assert mock_post.call_args_list[0].kwargs["json"]["payload"] == {"items": [items[0]]}
    assert mock_post.call_args_list[1].kwargs["json"]["payload"] == {"items": [items[1]]}
    mock_sleep.assert_called_once_with(3.1)


def test_send_via_gas_relay_items_retries_once_on_429_and_fails_fast_on_400_chat():
    items = [{"photo": "https://img/1.jpg", "caption": "One"}]
    responses = [
        _mock_response(200, {"status": "error", "message": "Telegram sendPhoto error (HTTP 429): Too Many Requests (retry_after=2)"}),
        _mock_response(200, {"status": "success", "data": {"sent": 1, "total": 1, "photos": 1, "fallbacks": 0}}),
    ]
    with patch("tools.mgeko_daily_telegram_digest.requests.post", side_effect=responses) as mock_post, \
         patch("tools.mgeko_daily_telegram_digest.time.sleep") as mock_sleep:
        stats = send_via_gas_relay_items(items, "https://example.test/exec", "secret", delay_seconds=0)

    assert stats == {"sent": 1, "photos": 1, "fallbacks": 0}
    assert mock_post.call_count == 2
    mock_sleep.assert_called_once_with(3.0)

    chat_err = _mock_response(200, {"status": "error", "message": "Telegram sendPhoto error (HTTP 400): Bad Request: chat not found"})
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=chat_err) as mock_post:
        with pytest.raises(RuntimeError, match="chat not found"):
            send_via_gas_relay_items(items, "https://example.test/exec", "secret", delay_seconds=0)
    assert mock_post.call_count == 1


def test_send_direct_telegram_items_photo_ok_fallback_and_fail_fast():
    items = [
        {"photo": "https://img/1.jpg", "caption": "One"},
        {"photo": "https://img/bad.webp", "caption": "Two"},
    ]
    responses = [
        _mock_response(200, {"ok": True, "result": {"message_id": 1}}),
        _mock_response(400, {"ok": False, "description": "Bad Request: failed to get HTTP URL content"}),
        _mock_response(200, {"ok": True, "result": {"message_id": 2}}),
    ]
    with patch("tools.mgeko_daily_telegram_digest.requests.post", side_effect=responses) as mock_post, \
         patch("tools.mgeko_daily_telegram_digest.time.sleep") as mock_sleep:
        stats = send_direct_telegram_items(items, "BOT_TOK", "CHAT_1", delay_seconds=1.5)

    assert stats == {"sent": 2, "photos": 1, "fallbacks": 1}
    assert mock_post.call_args_list[0].args[0].endswith("/sendPhoto")
    assert mock_post.call_args_list[1].args[0].endswith("/sendPhoto")
    assert mock_post.call_args_list[2].args[0].endswith("/sendMessage")
    mock_sleep.assert_called_once_with(1.5)

    forbidden = _mock_response(403, {"ok": False, "description": "Forbidden: bot was blocked"})
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=forbidden) as mock_post:
        with pytest.raises(RuntimeError, match="403"):
            send_direct_telegram_items([items[0]], "BOT_TOK", "CHAT_1", delay_seconds=0)
    assert mock_post.call_count == 1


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


def test_direct_send_photo_rejects_negative_retry_after_without_sleep():
    items = [{"photo": "https://img/1.jpg", "caption": "One"}]
    resp = _mock_response(
        429,
        {"ok": False, "description": "Too Many Requests", "parameters": {"retry_after": -5}},
    )
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=resp) as mock_post, \
         patch("tools.mgeko_daily_telegram_digest.time.sleep") as mock_sleep:
        with pytest.raises(RuntimeError, match="HTTP 429"):
            send_direct_telegram_items(items, "BOT_TOK", "CHAT_1", delay_seconds=0)
    assert mock_post.call_count == 1
    mock_sleep.assert_not_called()


def test_oversized_retry_after_fails_fast_without_sleep_direct_and_gas():
    items = [{"photo": "https://img/1.jpg", "caption": "One"}]

    direct_resp = _mock_response(
        429,
        {"ok": False, "description": "Too Many Requests", "parameters": {"retry_after": 3600}},
    )
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=direct_resp) as mock_post, \
         patch("tools.mgeko_daily_telegram_digest.time.sleep") as mock_sleep:
        with pytest.raises(RuntimeError, match=f"{MAX_RETRY_AFTER_SECONDS:g}"):
            send_direct_telegram_items(items, "BOT_TOK", "CHAT_1", delay_seconds=0)
    assert mock_post.call_count == 1
    mock_sleep.assert_not_called()

    gas_resp = _mock_response(
        200,
        {"status": "error", "message": "Telegram sendPhoto error (HTTP 429): Too Many Requests (retry_after=3600)"},
    )
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=gas_resp) as mock_post, \
         patch("tools.mgeko_daily_telegram_digest.time.sleep") as mock_sleep:
        with pytest.raises(RuntimeError, match=f"{MAX_RETRY_AFTER_SECONDS:g}"):
            send_via_gas_relay_items(items, "https://example.test/exec", "secret", delay_seconds=0)
    assert mock_post.call_count == 1
    mock_sleep.assert_not_called()


def test_send_via_gas_relay_items_redacts_passcode_in_errors():
    items = [{"photo": "https://img/1.jpg", "caption": "One"}]
    secret = "SUPER_SECRET_PASS_999"

    with patch(
        "tools.mgeko_daily_telegram_digest.requests.post",
        side_effect=requests.RequestException(f"connection failed passcode={secret}"),
    ):
        with pytest.raises(RuntimeError) as exc_info:
            send_via_gas_relay_items(items, "https://example.test/exec", secret, delay_seconds=0)
    assert secret not in str(exc_info.value)
    assert "[REDACTED]" in str(exc_info.value)

    http_resp = _mock_response(500, None, text=f"Server error echoing {secret}")
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=http_resp):
        with pytest.raises(RuntimeError) as exc_info:
            send_via_gas_relay_items(items, "https://example.test/exec", secret, delay_seconds=0)
    assert secret not in str(exc_info.value)
    assert "[REDACTED]" in str(exc_info.value)

    body_resp = _mock_response(200, {"status": "error", "message": f"Invalid passcode {secret}"})
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=body_resp):
        with pytest.raises(RuntimeError) as exc_info:
            send_via_gas_relay_items(items, "https://example.test/exec", secret, delay_seconds=0)
    assert secret not in str(exc_info.value)
    assert "[REDACTED]" in str(exc_info.value)

    mismatch_resp = _mock_response(200, {"status": "success", "data": {"sent": 0, "echo": secret}})
    with patch("tools.mgeko_daily_telegram_digest.requests.post", return_value=mismatch_resp):
        with pytest.raises(RuntimeError) as exc_info:
            send_via_gas_relay_items(items, "https://example.test/exec", secret, delay_seconds=0)
    assert secret not in str(exc_info.value)
    assert "[REDACTED]" in str(exc_info.value)
