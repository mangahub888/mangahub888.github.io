"""Unit tests for Google OAuth2 credential refresh & re-auth fallback."""

from __future__ import annotations

import os
import tempfile
import unittest
from unittest.mock import MagicMock, patch

from google.auth.exceptions import RefreshError

from tools.translator.gdocs_client import SCOPES, get_google_credentials


class TestGetGoogleCredentialsReauth(unittest.TestCase):
    """Tests for local OAuth2 refresh handling in get_google_credentials()."""

    def setUp(self) -> None:
        self._env_patch = patch.dict(
            os.environ,
            {"GOOGLE_ACCESS_TOKEN": "", "GDRIVE_SERVICE_ACCOUNT_KEY": ""},
            clear=False,
        )
        self._env_patch.start()

    def tearDown(self) -> None:
        self._env_patch.stop()

    def test_refresh_error_removes_stale_token_and_runs_installed_app_flow(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            token_path = os.path.join(tmpdir, "token.json")
            creds_path = os.path.join(tmpdir, "credentials.json")
            with open(token_path, "w", encoding="utf-8") as f:
                f.write('{"token": "stale"}')
            with open(creds_path, "w", encoding="utf-8") as f:
                f.write('{"installed": {"client_id": "dummy"}}')

            stale_creds = MagicMock()
            stale_creds.valid = False
            stale_creds.expired = True
            stale_creds.refresh_token = "revoked-refresh-token"
            stale_creds.refresh.side_effect = RefreshError(
                "invalid_grant: Token has been expired or revoked."
            )

            fresh_creds = MagicMock()
            fresh_creds.to_json.return_value = '{"token": "fresh-oauth-token"}'

            token_removed_before_flow = False

            def fake_run_local_server(port: int = 0) -> MagicMock:
                nonlocal token_removed_before_flow
                self.assertEqual(port, 0)
                token_removed_before_flow = not os.path.exists(token_path)
                return fresh_creds

            fake_flow = MagicMock()
            fake_flow.run_local_server.side_effect = fake_run_local_server

            with (
                patch(
                    "google.oauth2.credentials.Credentials.from_authorized_user_file",
                    return_value=stale_creds,
                ) as mock_from_file,
                patch(
                    "google_auth_oauthlib.flow.InstalledAppFlow.from_client_secrets_file",
                    return_value=fake_flow,
                ) as mock_flow_cls,
            ):
                result = get_google_credentials(
                    token_path=token_path,
                    credentials_path=creds_path,
                )

            self.assertIs(result, fresh_creds)
            mock_from_file.assert_called_once_with(token_path, SCOPES)
            stale_creds.refresh.assert_called_once()
            self.assertTrue(
                token_removed_before_flow,
                "Stale token.json should be removed before running InstalledAppFlow",
            )
            mock_flow_cls.assert_called_once_with(creds_path, SCOPES)
            fake_flow.run_local_server.assert_called_once_with(port=0)
            with open(token_path, "r", encoding="utf-8") as f:
                self.assertEqual(f.read(), '{"token": "fresh-oauth-token"}')

    def test_refresh_error_without_credentials_file_removes_stale_token_and_raises(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            token_path = os.path.join(tmpdir, "token.json")
            missing_creds_path = os.path.join(tmpdir, "credentials.json")
            with open(token_path, "w", encoding="utf-8") as f:
                f.write('{"token": "stale"}')

            stale_creds = MagicMock()
            stale_creds.valid = False
            stale_creds.expired = True
            stale_creds.refresh_token = "revoked-refresh-token"
            stale_creds.refresh.side_effect = RefreshError(
                "invalid_grant: Token has been expired or revoked."
            )

            with (
                patch(
                    "google.oauth2.credentials.Credentials.from_authorized_user_file",
                    return_value=stale_creds,
                ),
                patch(
                    "google_auth_oauthlib.flow.InstalledAppFlow.from_client_secrets_file"
                ) as mock_flow_cls,
            ):
                with self.assertRaises(RuntimeError):
                    get_google_credentials(
                        token_path=token_path,
                        credentials_path=missing_creds_path,
                    )

            self.assertFalse(
                os.path.exists(token_path),
                "Stale token.json should be removed even when credentials.json is missing",
            )
            mock_flow_cls.assert_not_called()

    def test_valid_expired_token_refreshes_in_place_without_flow(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            token_path = os.path.join(tmpdir, "token.json")
            creds_path = os.path.join(tmpdir, "credentials.json")
            with open(token_path, "w", encoding="utf-8") as f:
                f.write('{"token": "old"}')
            with open(creds_path, "w", encoding="utf-8") as f:
                f.write('{"installed": {"client_id": "dummy"}}')

            expired_creds = MagicMock()
            expired_creds.valid = False
            expired_creds.expired = True
            expired_creds.refresh_token = "valid-refresh-token"
            expired_creds.to_json.return_value = '{"token": "refreshed-in-place"}'

            def fake_refresh(_request: object) -> None:
                expired_creds.valid = True
                expired_creds.expired = False

            expired_creds.refresh.side_effect = fake_refresh

            with (
                patch(
                    "google.oauth2.credentials.Credentials.from_authorized_user_file",
                    return_value=expired_creds,
                ),
                patch(
                    "google_auth_oauthlib.flow.InstalledAppFlow.from_client_secrets_file"
                ) as mock_flow_cls,
            ):
                result = get_google_credentials(
                    token_path=token_path,
                    credentials_path=creds_path,
                )

            self.assertIs(result, expired_creds)
            expired_creds.refresh.assert_called_once()
            mock_flow_cls.assert_not_called()
            with open(token_path, "r", encoding="utf-8") as f:
                self.assertEqual(f.read(), '{"token": "refreshed-in-place"}')


if __name__ == "__main__":
    unittest.main()
