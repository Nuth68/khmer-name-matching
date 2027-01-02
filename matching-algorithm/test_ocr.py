import io
import os
import subprocess
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from api_server import app


class OcrApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        image = Image.new("RGB", (32, 20), "white")
        output = io.BytesIO()
        image.save(output, format="PNG")
        self.image = output.getvalue()

    def tearDown(self):
        self.client.close()

    def test_extracts_text_with_private_service_token(self):
        with patch.dict(os.environ, {"OCR_SERVICE_TOKEN": "test-secret"}), patch(
            "ocr.subprocess.run",
            return_value=subprocess.CompletedProcess([], 0, "សុខ ដារ៉ា\nSOK DARA".encode(), b""),
        ) as run:
            response = self.client.post(
                "/api/ocr/extract",
                headers={"Authorization": "Bearer test-secret"},
                files={"file": ("id.png", self.image, "image/png")},
            )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"text": "សុខ ដារ៉ា\nSOK DARA"})
        self.assertEqual(run.call_args.kwargs["input"], self.image)

    def test_rejects_missing_token_and_non_image(self):
        with patch.dict(os.environ, {"OCR_SERVICE_TOKEN": "test-secret"}):
            unauthorized = self.client.post(
                "/api/ocr/extract", files={"file": ("id.png", self.image, "image/png")}
            )
            invalid = self.client.post(
                "/api/ocr/extract",
                headers={"Authorization": "Bearer test-secret"},
                files={"file": ("id.png", b"not an image", "image/png")},
            )
        self.assertEqual(unauthorized.status_code, 403)
        self.assertEqual(invalid.status_code, 400)

    def test_downsizes_large_image_before_ocr(self):
        with patch.dict(os.environ, {"OCR_SERVICE_TOKEN": "test-secret"}), patch(
            "ocr.MAX_OCR_PIXELS", 200
        ), patch(
            "ocr.subprocess.run",
            return_value=subprocess.CompletedProcess([], 0, b"text", b""),
        ) as run:
            response = self.client.post(
                "/api/ocr/extract",
                headers={"Authorization": "Bearer test-secret"},
                files={"file": ("id.png", self.image, "image/png")},
            )
        self.assertEqual(response.status_code, 200)
        with Image.open(io.BytesIO(run.call_args.kwargs["input"])) as resized:
            self.assertLessEqual(resized.width * resized.height, 200)

    def test_rejects_image_above_source_pixel_limit(self):
        with patch.dict(os.environ, {"OCR_SERVICE_TOKEN": "test-secret"}), patch(
            "ocr.MAX_SOURCE_PIXELS", 300
        ):
            response = self.client.post(
                "/api/ocr/extract",
                headers={"Authorization": "Bearer test-secret"},
                files={"file": ("id.png", self.image, "image/png")},
            )
        self.assertEqual(response.status_code, 413)

    def test_accepts_phone_sized_photo_above_name_request_limit(self):
        image = io.BytesIO()
        Image.new("RGB", (4000, 3100), "white").save(image, format="PNG")
        self.assertGreater(len(image.getvalue()), 16_384)
        with patch.dict(os.environ, {"OCR_SERVICE_TOKEN": "test-secret"}), patch(
            "ocr.subprocess.run",
            return_value=subprocess.CompletedProcess([], 0, b"", b""),
        ) as run:
            response = self.client.post(
                "/api/ocr/extract",
                headers={"Authorization": "Bearer test-secret"},
                files={"file": ("photo.png", image.getvalue(), "image/png")},
            )
        self.assertEqual(response.status_code, 200)
        with Image.open(io.BytesIO(run.call_args.kwargs["input"])) as resized:
            self.assertLessEqual(resized.width * resized.height, 8_000_000)


if __name__ == "__main__":
    unittest.main()
