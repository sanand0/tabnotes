#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow>=11"]
# ///
"""Verify final submission images and strip optional PNG metadata."""

from pathlib import Path

from PIL import Image


FINAL = Path(__file__).resolve().parents[1] / "final"
EXPECTED = {
    "hero.png",
    "thumbnail.png",
    "gallery-01-working-memory.png",
    "gallery-02-context-search.png",
    "gallery-03-close-keep-reopen.png",
    "gallery-04-recover-without-guessing.png",
    "gallery-05-actions-and-fields.png",
    "gallery-06-private-portable.png",
}

found = {path.name for path in FINAL.glob("*.png")}
if found != EXPECTED:
    raise SystemExit(
        f"Unexpected final image set: missing={EXPECTED - found}, extra={found - EXPECTED}"
    )
for path in sorted(FINAL.glob("*.png")):
    with Image.open(path) as image:
        if image.size != (1500, 1000) or image.format != "PNG":
            raise SystemExit(f"Invalid image format or dimensions: {path}")
        clean = image.convert("RGB")
    clean.save(path, "PNG", optimize=True)
    size = path.stat().st_size
    if size >= 5_000_000:
        raise SystemExit(f"Image exceeds 5 MB: {path} ({size} bytes)")
    with Image.open(path) as image:
        if image.info:
            raise SystemExit(f"PNG metadata remains in {path}: {sorted(image.info)}")
    print(f"OK {path.name}: 1500x1000, {size} bytes, metadata stripped")
