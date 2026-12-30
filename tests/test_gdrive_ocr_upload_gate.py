"""Unit tests for Drive upload retries, fail-fast upload gate, and OAuth2 refresh auth."""

from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from tools import gdrive_ocr_job as ocr_job


class TestUploadFileToSourceFolderRetry(unittest.TestCase):
    """Tests for bounded retry + exponential backoff in upload_file_to_source_folder()."""

    def _make_drive_service(self, create_side_effect=None, list_files=None):
        service = MagicMock()
        files_api = service.files.return_value
        files_api.list.return_value.execute.return_value = {"files": list_files or []}
        if create_side_effect is not None:
            files_api.create.return_value.execute.side_effect = create_side_effect
        else:
            files_api.create.return_value.execute.return_value = {"id": "created-id"}
        return service

    def test_retries_transient_error_and_succeeds_with_exponential_backoff(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            file_path = Path(tmpdir) / "chapter_ocr.txt"
            file_path.write_text("[#1] hello", encoding="utf-8")

            service = self._make_drive_service(
                create_side_effect=[
                    RuntimeError("transient 503"),
                    RuntimeError("transient 500"),
                    {"id": "uploaded-123"},
                ]
            )
            sleeps: list[float] = []

            result = ocr_job.upload_file_to_source_folder(
                service,
                "folder-abc",
                file_path,
                max_retries=3,
                backoff_base=1.0,
                sleep_fn=sleeps.append,
            )

            self.assertEqual(result, "uploaded-123")
            self.assertEqual(service.files.return_value.create.call_count, 3)
            self.assertEqual(sleeps, [1.0, 2.0])

    def test_returns_none_after_exhausting_retries(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            file_path = Path(tmpdir) / "chapter.mtp"
            file_path.write_text("{}", encoding="utf-8")

            service = self._make_drive_service(
                create_side_effect=[
                    RuntimeError("err 1"),
                    RuntimeError("err 2"),
                    RuntimeError("err 3"),
                ]
            )
            sleeps: list[float] = []

            result = ocr_job.upload_file_to_source_folder(
                service,
                "folder-abc",
                file_path,
                max_retries=3,
                backoff_base=1.0,
                sleep_fn=sleeps.append,
            )

            self.assertIsNone(result)
            self.assertEqual(service.files.return_value.create.call_count, 3)
            self.assertEqual(sleeps, [1.0, 2.0])

    def test_retries_update_path_when_file_exists(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            file_path = Path(tmpdir) / "chapter_ocr.txt"
            file_path.write_text("[#1] updated", encoding="utf-8")

            service = self._make_drive_service(list_files=[{"id": "existing-1", "name": file_path.name}])
            service.files.return_value.update.return_value.execute.side_effect = [
                RuntimeError("timeout"),
                {"id": "existing-1"},
            ]
            sleeps: list[float] = []

            result = ocr_job.upload_file_to_source_folder(
                service,
                "folder-abc",
                file_path,
                max_retries=3,
                backoff_base=0.5,
                sleep_fn=sleeps.append,
            )

            self.assertEqual(result, "existing-1")
            self.assertEqual(service.files.return_value.update.call_count, 2)
            self.assertEqual(sleeps, [0.5])

    def test_empty_response_missing_id_retries_and_returns_none(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            file_path = Path(tmpdir) / "chapter_ocr.txt"
            file_path.write_text("[#1] hello", encoding="utf-8")

            service = self._make_drive_service(create_side_effect=[{}, {}, {}])
            sleeps: list[float] = []

            result = ocr_job.upload_file_to_source_folder(
                service,
                "folder-abc",
                file_path,
                max_retries=3,
                backoff_base=0.25,
                sleep_fn=sleeps.append,
            )

            self.assertIsNone(result)
            self.assertEqual(service.files.return_value.create.call_count, 3)
            self.assertEqual(sleeps, [0.25, 0.5])


class TestGetDriveServiceOAuthRefreshToken(unittest.TestCase):
    """Tests for GDRIVE_OAUTH_TOKEN_JSON support and auth priority in get_drive_service()."""

    def test_oauth_token_json_raw_string_refreshes_when_expired(self) -> None:
        oauth_payload = {
            "client_id": "test-client-id",
            "client_secret": "test-client-secret",
            "refresh_token": "super-secret-refresh-token",
            "token_uri": "https://oauth2.googleapis.com/token",
        }
        creds = MagicMock()
        creds.valid = False
        creds.expired = True
        creds.token = None
        creds.refresh_token = "super-secret-refresh-token"
        fake_service = MagicMock()

        with (
            patch.dict(
                os.environ,
                {
                    "GOOGLE_ACCESS_TOKEN": "",
                    "GDRIVE_OAUTH_TOKEN_JSON": json.dumps(oauth_payload),
                    "GDRIVE_SERVICE_ACCOUNT_KEY": "",
                },
                clear=False,
            ),
            patch(
                "google.oauth2.credentials.Credentials.from_authorized_user_info",
                return_value=creds,
            ) as mock_from_info,
            patch("googleapiclient.discovery.build", return_value=fake_service) as mock_build,
        ):
            service = ocr_job.get_drive_service()

        self.assertIs(service, fake_service)
        mock_from_info.assert_called_once()
        creds.refresh.assert_called_once()
        mock_build.assert_called_once_with("drive", "v3", credentials=creds)

    def test_oauth_token_json_file_path_supported(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            token_file = Path(tmpdir) / "oauth_token.json"
            token_file.write_text(
                json.dumps(
                    {
                        "client_id": "cid",
                        "client_secret": "csec",
                        "refresh_token": "rtok",
                        "token": "already-valid",
                    }
                ),
                encoding="utf-8",
            )
            creds = MagicMock()
            creds.valid = True
            creds.expired = False
            creds.token = "already-valid"
            fake_service = MagicMock()

            with (
                patch.dict(
                    os.environ,
                    {
                        "GOOGLE_ACCESS_TOKEN": "",
                        "GDRIVE_OAUTH_TOKEN_JSON": str(token_file),
                        "GDRIVE_SERVICE_ACCOUNT_KEY": "",
                    },
                    clear=False,
                ),
                patch(
                    "google.oauth2.credentials.Credentials.from_authorized_user_info",
                    return_value=creds,
                ) as mock_from_info,
                patch("googleapiclient.discovery.build", return_value=fake_service),
            ):
                service = ocr_job.get_drive_service()

        self.assertIs(service, fake_service)
        mock_from_info.assert_called_once()
        creds.refresh.assert_not_called()

    def test_auth_priority_access_token_beats_oauth_and_service_account(self) -> None:
        fake_service = MagicMock()
        with (
            patch.dict(
                os.environ,
                {
                    "GOOGLE_ACCESS_TOKEN": "direct-access-token",
                    "GDRIVE_OAUTH_TOKEN_JSON": '{"client_id":"c","client_secret":"s","refresh_token":"r"}',
                    "GDRIVE_SERVICE_ACCOUNT_KEY": '{"type":"service_account"}',
                },
                clear=False,
            ),
            patch("google.oauth2.credentials.Credentials.from_authorized_user_info") as mock_oauth,
            patch("google.oauth2.service_account.Credentials.from_service_account_info") as mock_sa,
            patch("googleapiclient.discovery.build", return_value=fake_service),
        ):
            service = ocr_job.get_drive_service()

        self.assertIs(service, fake_service)
        mock_oauth.assert_not_called()
        mock_sa.assert_not_called()

    def test_service_account_padded_file_path_supported(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            sa_file = Path(tmpdir) / "sa.json"
            sa_file.write_text('{"type": "service_account"}', encoding="utf-8")
            fake_creds = MagicMock()
            fake_service = MagicMock()

            with (
                patch.dict(
                    os.environ,
                    {
                        "GOOGLE_ACCESS_TOKEN": "",
                        "GDRIVE_OAUTH_TOKEN_JSON": "",
                        "GDRIVE_SERVICE_ACCOUNT_KEY": f"  {sa_file}  ",
                    },
                    clear=False,
                ),
                patch(
                    "google.oauth2.service_account.Credentials.from_service_account_file",
                    return_value=fake_creds,
                ) as mock_from_file,
                patch("googleapiclient.discovery.build", return_value=fake_service),
            ):
                service = ocr_job.get_drive_service()

        self.assertIs(service, fake_service)
        mock_from_file.assert_called_once_with(str(sa_file), scopes=["https://www.googleapis.com/auth/drive"])


class TestMainUploadGateFailFast(unittest.TestCase):
    """Tests that main() fails fast and never notifies GAS when required uploads fail."""

    def _run_main(self, out_dir: Path, drive_service, upload_side_effect=None, defer_notify: bool = False):
        argv = [
            "gdrive_ocr_job.py",
            "--folder-id",
            "folder-123",
            "--manga-name",
            "TestManga",
            "--chapter-num",
            "10",
            "--queue-id",
            "Q-999",
            "--output-dir",
            str(out_dir),
            "--model-path",
            str(out_dir / "best.pt"),
            "--upload-to-source",
        ]
        if defer_notify:
            argv.append("--defer-gas-notify")

        (out_dir / "best.pt").write_bytes(b"fake")
        fake_img = out_dir / "001.jpg"
        fake_img.write_bytes(b"img")

        def fake_build_mtp(_images, _results, mtp_path, direction="ltr"):
            Path(mtp_path).write_text("{}", encoding="utf-8")
            return Path(mtp_path)

        with (
            patch.object(sys, "argv", argv),
            patch.object(ocr_job, "get_drive_service", return_value=drive_service),
            patch.object(ocr_job, "get_source_folder_name", return_value="Ch10"),
            patch.object(ocr_job, "fetch_manga_metadata_from_gas", return_value=None),
            patch.object(ocr_job, "download_images_from_gdrive", return_value=[str(fake_img)]),
            patch.object(
                ocr_job,
                "run_ocr_on_chapter",
                return_value={"001.jpg": {"lines_count": 1, "lines": [{"text": "hi"}]}},
            ),
            patch.object(ocr_job, "build_prompt2_tempt_content", return_value="prompt"),
            patch.object(ocr_job, "build_mtp_package", side_effect=fake_build_mtp),
            patch.object(ocr_job, "upload_file_to_source_folder", side_effect=upload_side_effect),
            patch.object(ocr_job, "notify_gas_ocr_completed") as mock_notify,
        ):
            exit_code = 0
            try:
                ocr_job.main()
            except SystemExit as exc:
                exit_code = exc.code if isinstance(exc.code, int) else 1
            return exit_code, mock_notify

    def test_upload_to_source_with_no_drive_service_exits_nonzero_and_skips_gas(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            out_dir = Path(tmpdir)
            exit_code, mock_notify = self._run_main(out_dir, drive_service=None)

            self.assertNotEqual(exit_code, 0)
            mock_notify.assert_not_called()
            self.assertFalse((out_dir / "gas_notify_payload.json").exists())

    def test_upload_to_source_with_failed_txt_upload_exits_nonzero_and_skips_deferred_payload(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            out_dir = Path(tmpdir)
            exit_code, mock_notify = self._run_main(
                out_dir,
                drive_service=MagicMock(),
                upload_side_effect=["mtp-id-ok", None, "prompt-id-ok"],
                defer_notify=True,
            )

            self.assertNotEqual(exit_code, 0)
            mock_notify.assert_not_called()
            self.assertFalse((out_dir / "gas_notify_payload.json").exists())

    def test_upload_to_source_with_failed_mtp_upload_exits_nonzero_and_skips_gas(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            out_dir = Path(tmpdir)
            exit_code, mock_notify = self._run_main(
                out_dir,
                drive_service=MagicMock(),
                upload_side_effect=[None, "txt-id-ok", "prompt-id-ok"],
            )

            self.assertNotEqual(exit_code, 0)
            mock_notify.assert_not_called()

    def test_upload_to_source_success_notifies_gas(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            out_dir = Path(tmpdir)
            exit_code, mock_notify = self._run_main(
                out_dir,
                drive_service=MagicMock(),
                upload_side_effect=["mtp-id-ok", "txt-id-ok", None],
            )

            self.assertEqual(exit_code, 0)
            mock_notify.assert_called_once()


if __name__ == "__main__":
    unittest.main()
