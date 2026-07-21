#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow>=11"]
# ///
"""Compose judge-ready artboards from real Tabnotes screenshots."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "source"
FINAL = ROOT / "final"
WIDTH, HEIGHT = 1500, 1000
INK = "#18212f"
MUTED = "#596273"
PAPER = "#f6f1e9"
WHITE = "#fffdf8"
ACCENT = "#c44725"
BLUE = "#2563eb"
GREEN = "#087f5b"
AMBER = "#d99100"
FONT = Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
BOLD = Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(BOLD if bold else FONT, size)


def canvas(color: str = PAPER) -> Image.Image:
    return Image.new("RGB", (WIDTH, HEIGHT), color)


def heading(image: Image.Image, title: str, subtitle: str = "") -> None:
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((60, 56, 76, 126), radius=8, fill=ACCENT)
    draw.text((102, 48), title, font=font(58, True), fill=INK)
    if subtitle:
        draw.text((104, 122), subtitle, font=font(25), fill=MUTED)


def crop(name: str, box: tuple[int, int, int, int] | None = None) -> Image.Image:
    image = Image.open(SOURCE / name).convert("RGB")
    return image.crop(box) if box else image


def framed(
    target: Image.Image,
    source: Image.Image,
    box: tuple[int, int, int, int],
    *,
    radius: int = 20,
    fit: str = "contain",
) -> None:
    x, y, width, height = box
    shadow = Image.new("RGBA", target.size, (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow)
    shadow_draw.rounded_rectangle(
        (x + 5, y + 12, x + width + 5, y + height + 12),
        radius=radius,
        fill=(18, 27, 43, 45),
    )
    target.paste(shadow.filter(ImageFilter.GaussianBlur(14)), (0, 0), shadow)
    scale = (
        max(width / source.width, height / source.height)
        if fit == "cover"
        else min(width / source.width, height / source.height)
    )
    resized = source.resize(
        (round(source.width * scale), round(source.height * scale)),
        Image.Resampling.LANCZOS,
    )
    left = max(0, (resized.width - width) // 2)
    top = max(0, (resized.height - height) // 2)
    panel = resized.crop((left, top, left + width, top + height))
    mask = Image.new("L", (width, height), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, width, height), radius=radius, fill=255
    )
    target.paste(panel, (x, y), mask)
    ImageDraw.Draw(target).rounded_rectangle(
        (x, y, x + width, y + height), radius=radius, outline="#d6cbbb", width=2
    )


def pill(
    image: Image.Image,
    xy: tuple[int, int],
    text: str,
    *,
    fill: str = WHITE,
    color: str = INK,
    size: int = 26,
) -> None:
    draw = ImageDraw.Draw(image)
    label_font = font(size, True)
    bounds = draw.textbbox((0, 0), text, font=label_font)
    width = bounds[2] - bounds[0] + 42
    height = bounds[3] - bounds[1] + 26
    x, y = xy
    draw.rounded_rectangle((x, y, x + width, y + height), radius=height // 2, fill=fill)
    draw.text((x + 21, y + 11), text, font=label_font, fill=color)


def save(image: Image.Image, name: str) -> None:
    FINAL.mkdir(parents=True, exist_ok=True)
    image.save(FINAL / name, "PNG", optimize=True)
    print(f"Composed {name}", flush=True)


hero = canvas("#eee8de")
framed(hero, crop("overview.png"), (30, 50, 1440, 900), radius=24, fit="cover")
save(hero, "hero.png")

thumbnail = canvas(INK)
draw = ImageDraw.Draw(thumbnail)
draw.text((62, 120), "Your browser", font=font(58, True), fill=WHITE)
draw.text((62, 187), "forgets.", font=font(74, True), fill="#ffb08f")
draw.text((62, 332), "Tabnotes", font=font(58, True), fill=WHITE)
draw.text((62, 399), "doesn't.", font=font(74, True), fill="#ffcf59")
draw.text((66, 540), "Search · Annotate · Recover", font=font(27, True), fill="#d8dee9")
draw.text((66, 612), "Durable browser working memory", font=font(24), fill="#9eabbc")
framed(
    thumbnail,
    crop("overview.png", (0, 0, 900, 850)),
    (580, 70, 870, 860),
    radius=28,
    fit="cover",
)
save(thumbnail, "thumbnail.png")

gallery = canvas()
heading(gallery, "Browser working memory", "Many tabs. One durable layer of context.")
framed(
    gallery,
    crop("working-memory.png", (0, 0, 1120, 535)),
    (70, 205, 1360, 700),
    radius=22,
    fit="cover",
)
pill(gallery, (1050, 920), "8 live workflows", fill=INK, color=WHITE, size=24)
save(gallery, "gallery-01-working-memory.png")

gallery = canvas()
heading(
    gallery,
    "Find the thought, not just the URL",
    "This search term exists in a note, not the page title.",
)
framed(
    gallery,
    crop("context-search.png", (0, 0, 1200, 210)),
    (90, 235, 1320, 250),
    radius=20,
    fit="cover",
)
draw = ImageDraw.Draw(gallery)
draw.line((170, 620, 170, 552), fill=ACCENT, width=6)
draw.text((135, 650), "Matched inside Notes", font=font(27, True), fill=ACCENT)
draw.text(
    (135, 704),
    "“Test crash-safe indexing without adding a remote service.”",
    font=font(34, True),
    fill=INK,
)
draw.text((135, 780), "The title never says crash-safe.", font=font(25), fill=MUTED)
save(gallery, "gallery-02-context-search.png")

gallery = canvas()
heading(
    gallery,
    "Close the tab. Keep the context.",
    "The same durable record, before and after reopening.",
)
pill(gallery, (90, 188), "1  CLOSED", fill="#ffe7e3", color="#a52a1f", size=24)
framed(
    gallery,
    crop("retention-closed.png", (0, 0, 1150, 205)),
    (90, 245, 1320, 240),
    radius=18,
    fit="cover",
)
pill(gallery, (90, 555), "2  REOPENED", fill="#dff7ec", color=GREEN, size=24)
framed(
    gallery,
    crop("retention-reopened.png", (0, 0, 1150, 205)),
    (90, 612, 1320, 240),
    radius=18,
    fit="cover",
)
draw = ImageDraw.Draw(gallery)
draw.text((930, 884), "Notes + tags intact", font=font(29, True), fill=GREEN)
save(gallery, "gallery-03-close-keep-reopen.png")

gallery = canvas()
heading(
    gallery,
    "Recover without guessing",
    "Unique evidence reconnects. Ambiguity stays visible.",
)
pill(
    gallery, (90, 180), "BEFORE · 4 UNMATCHED", fill="#fff0c2", color="#7a5200", size=22
)
framed(
    gallery,
    crop("recovery-before.png", (0, 0, 1440, 325)),
    (80, 230, 1340, 300),
    radius=18,
    fit="cover",
)
pill(gallery, (90, 590), "AFTER · 1 UNIQUE MATCH", fill="#dff7ec", color=GREEN, size=22)
framed(
    gallery,
    crop("recovery-after.png", (0, 0, 1440, 275)),
    (80, 640, 1340, 255),
    radius=18,
    fit="cover",
)
draw = ImageDraw.Draw(gallery)
draw.text(
    (875, 920), "Uncertain records remain Unmatched", font=font(25, True), fill=AMBER
)
save(gallery, "gallery-04-recover-without-guessing.png")

gallery = canvas()
heading(
    gallery,
    "Make every tab actionable",
    "Select work, preserve context, and act in bulk.",
)
framed(
    gallery,
    crop("actions-fields.png", (0, 0, 1320, 610)),
    (60, 200, 1380, 650),
    radius=22,
    fit="cover",
)
for x, label in zip(
    (120, 330, 525, 800, 1060),
    ("Notes", "Tags", "Next action", "Priority", "Bulk actions"),
):
    pill(
        gallery,
        (x, 885),
        label,
        fill=INK if label == "Bulk actions" else WHITE,
        color=WHITE if label == "Bulk actions" else INK,
        size=22,
    )
save(gallery, "gallery-05-actions-and-fields.png")

gallery = canvas()
heading(gallery, "Local, private, portable", "Your context stays in your browser.")
framed(
    gallery,
    crop("overview.png", (980, 755, 1440, 900)),
    (150, 230, 1200, 330),
    radius=20,
    fit="cover",
)
draw = ImageDraw.Draw(gallery)
draw.text((750, 600), "No page contents", anchor="mm", font=font(40, True), fill=INK)
draw.text((750, 675), "·", anchor="mm", font=font(42, True), fill=ACCENT)
draw.text(
    (750, 748), "No server · No account", anchor="mm", font=font(40, True), fill=INK
)
draw.text(
    (750, 850),
    "JSON backup  ·  TSV snapshot  ·  optional live TSV",
    anchor="mm",
    font=font(26),
    fill=MUTED,
)
save(gallery, "gallery-06-private-portable.png")
