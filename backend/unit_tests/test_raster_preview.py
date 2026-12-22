import struct

import pytest
import pyvips

from app.services.docx_preview_assets import _raster_preview


@pytest.mark.parametrize("payload", [b"<svg/>", b"%PDF-1.7", b"BM", b"BM" + bytes(52)])
def test_ignore_non_raster_or_invalid_bitmap(payload):
    assert _raster_preview(payload) is None


def test_convert_padded_bitmap_bottom_up():
    header = b"BM" + struct.pack("<IIIIiiHHI", 62, 0, 54, 40, 1, 2, 1, 24, 0) + bytes(20)
    data = header + bytes([255, 0, 0, 0, 0, 0, 255, 0])
    png, width, height = _raster_preview(data)
    assert (width, height) == (1, 2)
    decoded = pyvips.Image.pngload_buffer(png)
    assert decoded(0, 0) == [255, 0, 0]
    assert decoded(0, 1) == [0, 0, 255]
    assert _raster_preview(data[:-1]) is None


def test_bound_preview_size_and_strip_metadata():
    image = pyvips.Image.black(4096, 32)
    image.set_type(pyvips.GValue.gstr_type, "png-comment-0-Comment", "private-comment")
    png, width, height = _raster_preview(image.pngsave_buffer())
    assert (width, height) == (2048, 16)
    assert b"private-comment" not in png
