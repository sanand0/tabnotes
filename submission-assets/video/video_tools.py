#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow>=11", "pyyaml>=6.0"]
# ///
"""Render and stitch Tabnotes Build Week video scenes.

Product scenes use recordings of the exact v0.1.1 extension with synthetic data.
Context and engineering scenes use motion graphics generated from real repository
text, metrics, commits, tests, and Playwright captures.
"""

from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys
from typing import Callable

from PIL import Image, ImageDraw, ImageFilter, ImageFont
import yaml

ROOT = Path(__file__).resolve().parents[2]
VIDEO = ROOT / "submission-assets" / "video"
AUDIO = VIDEO / "audio"
RAW = VIDEO / "raw"
MOTION = VIDEO / "motion"
SEGMENTS = VIDEO / "segments"
FINAL = VIDEO / "final"
SOURCE = ROOT / "submission-assets" / "source"
GALLERY = ROOT / "submission-assets" / "final"
SCENES_PATH = VIDEO / "scenes.yaml"
FPS = 25
WIDTH, HEIGHT = 1920, 1080
PRODUCT_SCENES = {"03", "04", "05", "06", "07"}
MOTION_SCENES = {"01", "02", "08", "09", "10", "11", "12"}

INK = "#18212f"
PAPER = "#f6f1e9"
WHITE = "#fffdf8"
MUTED = "#657083"
ACCENT = "#c44725"
BLUE = "#2563eb"
GREEN = "#087f5b"
AMBER = "#d99100"
RED = "#b42318"

FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")
FONT = FONT_DIR / "DejaVuSans.ttf"
BOLD = FONT_DIR / "DejaVuSans-Bold.ttf"
MONO = FONT_DIR / "DejaVuSansMono.ttf"
MONO_BOLD = FONT_DIR / "DejaVuSansMono-Bold.ttf"


def run(command: list[str], **kwargs) -> subprocess.CompletedProcess:
    return subprocess.run(command, check=True, **kwargs)


def ffprobe_duration(path: Path) -> float:
    result = run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        capture_output=True,
        text=True,
    )
    return float(result.stdout.strip())


def load_scenes() -> list[dict]:
    return yaml.safe_load(SCENES_PATH.read_text())["scenes"]


def scene_audio(scene: dict) -> Path:
    return AUDIO / f"{scene['id']}-{scene['slug']}.mp3"


def has_narration(scene: dict) -> bool:
    return bool(str(scene.get("narration", "")).strip())


def scene_duration(scene: dict) -> float:
    if has_narration(scene):
        return ffprobe_duration(scene_audio(scene))
    return float(scene["duration_seconds"])


def transition_in(scene: dict) -> float:
    return float(scene.get("transition_in", 0))


def font(size: int, *, bold: bool = False, mono: bool = False) -> ImageFont.FreeTypeFont:
    path = MONO_BOLD if mono and bold else MONO if mono else BOLD if bold else FONT
    return ImageFont.truetype(path, size)


def ease(value: float) -> float:
    value = max(0.0, min(1.0, value))
    return value * value * (3 - 2 * value)


def mix(a: float, b: float, t: float) -> float:
    return a + (b - a) * ease(t)


def alpha(value: float) -> int:
    return round(max(0.0, min(1.0, value)) * 255)


def wrapped(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.FreeTypeFont, width: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if current and draw.textbbox((0, 0), candidate, font=fnt)[2] > width:
            lines.append(current)
            current = word
        else:
            current = candidate
    if current:
        lines.append(current)
    return lines


def draw_lines(
    draw: ImageDraw.ImageDraw,
    xy: tuple[int, int],
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill: str,
    width: int,
    spacing: int = 10,
) -> int:
    x, y = xy
    for line in wrapped(draw, text, fnt, width):
        draw.text((x, y), line, font=fnt, fill=fill)
        y += fnt.size + spacing
    return y


def title(image: Image.Image, scene: dict, subtitle: str = "") -> None:
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((70, 58, 86, 133), radius=8, fill=ACCENT)
    draw.text((112, 50), scene["title"], font=font(54, bold=True), fill=INK)
    if subtitle:
        draw.text((114, 122), subtitle, font=font(24), fill=MUTED)
    draw.text((1775, 68), f"{scene['id']} / 12", font=font(20, bold=True), fill=MUTED)


def fit(image: Image.Image, box: tuple[int, int, int, int], *, cover: bool = False) -> Image.Image:
    x, y, w, h = box
    scale = max(w / image.width, h / image.height) if cover else min(w / image.width, h / image.height)
    resized = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
    if cover:
        left = max(0, (resized.width - w) // 2)
        top = max(0, (resized.height - h) // 2)
        return resized.crop((left, top, left + w, top + h))
    canvas = Image.new("RGB", (w, h), WHITE)
    canvas.paste(resized, ((w - resized.width) // 2, (h - resized.height) // 2))
    return canvas


def paste_card(
    target: Image.Image,
    source: Image.Image,
    box: tuple[int, int, int, int],
    *,
    radius: int = 24,
    cover: bool = False,
    opacity: float = 1.0,
) -> None:
    x, y, w, h = box
    shadow = Image.new("RGBA", target.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((x + 8, y + 14, x + w + 8, y + h + 14), radius=radius, fill=(10, 20, 35, 45))
    target.paste(shadow.filter(ImageFilter.GaussianBlur(16)), (0, 0), shadow)
    panel = fit(source.convert("RGB"), box, cover=cover).convert("RGBA")
    panel.putalpha(alpha(opacity))
    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w, h), radius=radius, fill=alpha(opacity))
    target.paste(panel, (x, y), mask)
    ImageDraw.Draw(target).rounded_rectangle((x, y, x + w, y + h), radius=radius, outline="#d3c9ba", width=2)


def code_card(
    target: Image.Image,
    box: tuple[int, int, int, int],
    heading: str,
    lines: list[str],
    *,
    highlight: set[int] | None = None,
    terminal: bool = False,
    opacity: float = 1.0,
) -> None:
    x, y, w, h = box
    overlay = Image.new("RGBA", target.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    fill = (18, 27, 43, alpha(opacity)) if terminal else (255, 253, 248, alpha(opacity))
    draw.rounded_rectangle((x, y, x + w, y + h), radius=24, fill=fill, outline=(112, 124, 142, alpha(opacity)), width=2)
    if terminal:
        for i, color in enumerate(("#ff6b6b", "#ffd43b", "#51cf66")):
            draw.ellipse((x + 24 + i * 27, y + 23, x + 39 + i * 27, y + 38), fill=color)
    draw.text((x + 28, y + 54), heading, font=font(23, bold=True, mono=terminal), fill=WHITE if terminal else INK)
    yy = y + 100
    line_font = font(20 if terminal else 21, mono=True)
    highlight = highlight or set()
    for index, line in enumerate(lines):
        if yy > y + h - 45:
            break
        if index in highlight:
            highlight_fill = (51, 65, 85, alpha(0.98 * opacity)) if terminal else (255, 232, 222, alpha(0.98 * opacity))
            draw.rounded_rectangle((x + 22, yy - 5, x + w - 22, yy + 28), radius=7, fill=highlight_fill)
            if terminal:
                draw.rounded_rectangle((x + 22, yy - 5, x + 28, yy + 28), radius=3, fill=(255, 207, 89, alpha(opacity)))
        draw.text((x + 34, yy), line[:84], font=line_font, fill=(242, 246, 252, alpha(opacity)) if terminal else (42, 52, 67, alpha(opacity)))
        yy += 32
    target.alpha_composite(overlay)


def zoomed(source: Image.Image, t: float, amount: float = 0.035) -> Image.Image:
    scale = 1 + amount * ease(t)
    w, h = source.size
    resized = source.resize((round(w * scale), round(h * scale)), Image.Resampling.LANCZOS)
    left = (resized.width - w) // 2
    top = (resized.height - h) // 2
    return resized.crop((left, top, left + w, top + h))


def tagline_card() -> Image.Image:
    canvas = Image.new("RGB", (WIDTH, HEIGHT), INK)
    draw = ImageDraw.Draw(canvas)
    name_font = font(92, bold=True)
    line_font = font(34)
    name = "Tabnotes"
    line = "Your browser forgets. Tabnotes doesn't."
    name_box = draw.textbbox((0, 0), name, font=name_font)
    line_box = draw.textbbox((0, 0), line, font=line_font)
    draw.text(((WIDTH - (name_box[2] - name_box[0])) / 2, 410), name, font=name_font, fill=WHITE)
    draw.text(((WIDTH - (line_box[2] - line_box[0])) / 2, 545), line, font=line_font, fill="#d8dee9")
    return canvas


def scene_01(scene: dict, t: float, d: float) -> Image.Image:
    return tagline_card()

def scene_02(scene: dict, t: float, d: float) -> Image.Image:
    canvas = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    fixture = json.loads((ROOT / "submission-assets" / "demo" / "demo-backup.json").read_text())
    records = fixture["records"][:8]
    title(canvas, scene, "Tabs are easy to keep open and easy to forget.")
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle((120, 210, 1800, 900), radius=30, fill=WHITE, outline="#d2c7b8", width=2)
    draw.rounded_rectangle((120, 210, 1800, 300), radius=30, fill=INK)
    count = round(mix(8, 100, min(1.0, t / 0.55)))
    draw.text((1450, 235), f"{count}+ open tabs", font=font(26, bold=True), fill="#ffcf59")
    card_w = 380
    for index, record in enumerate(records):
        enter = ease((t * 1.6 - index * 0.08) / 0.28)
        row, col = divmod(index, 4)
        x = 165 + col * 405
        y = 345 + row * 225 + round((1 - enter) * 75)
        category = record["fields"]["tags"][0]
        draw.rounded_rectangle((x, y, x + card_w, y + 175), radius=18, fill="#f4f6f9", outline="#d6dce5", width=2)
        draw.rounded_rectangle((x + 18, y + 18, x + 150, y + 51), radius=16, fill="#e8eefc")
        draw.text((x + 34, y + 24), category, font=font(17, bold=True), fill=BLUE)
        draw_lines(draw, (x + 20, y + 68), record["lastKnown"]["title"], font(24, bold=True), INK, card_w - 40, 5)
        note = record["fields"]["notes"]
        draw.text((x + 20, y + 142), note[:42] + ("..." if len(note) > 42 else ""), font=font(15), fill=MUTED)
    return canvas


def scene_08(scene: dict, t: float, d: float) -> Image.Image:
    canvas = Image.new("RGBA", (WIDTH, HEIGHT), PAPER)
    title(canvas, scene, "The build trail is public and reproducible.")
    phase = t * 3
    command_lines = [
        "$ codex --yolo --model gpt-5.6-sol",
        "Prepare this repository for OpenAI Build Week.",
        "Preserve ambiguous records as Unmatched.",
        "Use only synthetic browser data for assets.",
        "Primary session:",
        "019f5a20-e97b-7e20-9900-02c7ffe135c4",
    ]
    code_card(canvas, (90, 210, 830, 690), "prompts.md", command_lines, highlight={0, 5}, terminal=True)
    if phase < 1.2:
        lines = [
            "Packaged extension search",
            "$ rg -ni 'openai|gemini|anthropic' \\",
            "    background.js sidepanel.js src manifest.json",
            "",
            "No AI API references found.",
            "",
            "The extension runs locally in the browser.",
        ]
    else:
        lines = [
            "Public build history",
            "6a6603d  Build durable Tabnotes extension",
            "d999dde  Reconcile tabs after crash",
            "d8a55be  Fix close action refresh race",
            "a1c4635  Release v0.1.1",
            "",
            "GPT-5.6 built it. The product does not call it.",
        ]
    code_card(canvas, (1000, 210, 830, 690), "Evidence", lines, highlight={4 if phase < 1.2 else 3, 6}, terminal=False)
    return canvas.convert("RGB")


def scene_09(scene: dict, t: float, d: float) -> Image.Image:
    canvas = Image.new("RGBA", (WIDTH, HEIGHT), PAPER)
    title(canvas, scene, "Each product rule has an observable check.")
    pairs = [
        ("A URL alone cannot prove identity.", "rejects URL-only and ambiguous identical-URL restoration"),
        ("Uncertain candidates stay Unmatched.", "preserves ambiguous old records as unmatched"),
        ("A refresh must preserve an edit.", "preserves the focused editor and unsaved selection"),
        ("Old file writes cannot overwrite new data.", "never lets old content overwrite newer content"),
    ]
    draw = ImageDraw.Draw(canvas)
    for index, (rule, check) in enumerate(pairs):
        appear = ease((t * 1.25 - index * 0.17) / 0.25)
        y = 210 + index * 200
        x1 = 90 - round((1 - appear) * 80)
        x2 = 1030 + round((1 - appear) * 80)
        draw.rounded_rectangle((x1, y, x1 + 720, y + 145), radius=22, fill=WHITE, outline="#d3c9ba", width=2)
        draw.text((x1 + 28, y + 25), f"Rule {index + 1}", font=font(20, bold=True), fill=ACCENT)
        draw_lines(draw, (x1 + 28, y + 63), rule, font(27, bold=True), INK, 650, 5)
        draw.line((830, y + 73, 1000, y + 73), fill=ACCENT, width=5)
        draw.polygon(((995, y + 61), (1020, y + 73), (995, y + 85)), fill=ACCENT)
        draw.rounded_rectangle((x2, y, x2 + 800, y + 145), radius=22, fill=INK, outline="#3a475b", width=2)
        draw.text((x2 + 28, y + 24), "Vitest", font=font(19, bold=True, mono=True), fill="#ffcf59")
        draw_lines(draw, (x2 + 28, y + 61), check, font(22, mono=True), WHITE, 730, 5)
    return canvas.convert("RGB")


def scene_10(scene: dict, t: float, d: float) -> Image.Image:
    canvas = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    title(canvas, scene, "The first version rendered every row.")
    draw = ImageDraw.Draw(canvas)
    progress = ease(t)
    before_alpha = 1 - 0.35 * progress
    draw.rounded_rectangle((120, 250, 900, 900), radius=32, fill="#fff3ef", outline="#e7b7a9", width=3)
    draw.text((175, 310), "BEFORE", font=font(28, bold=True), fill=RED)
    draw.text((175, 405), "8,563 ms", font=font(88, bold=True), fill=INK)
    draw.text((180, 525), "mount", font=font(26), fill=MUTED)
    draw.text((175, 640), "70,064", font=font(70, bold=True), fill=INK)
    draw.text((180, 735), "DOM elements", font=font(26), fill=MUTED)
    draw.rounded_rectangle((1020, 250, 1800, 900), radius=32, fill="#effaf6", outline="#9ed8c4", width=3)
    draw.text((1075, 310), "AFTER", font=font(28, bold=True), fill=GREEN)
    mount = round(mix(8563, 149, min(1.0, t * 1.25)))
    elements = round(mix(70064, 1748, min(1.0, max(0, t * 1.25 - 0.12))))
    draw.text((1075, 405), f"{mount:,} ms", font=font(88, bold=True), fill=INK)
    draw.text((1080, 525), "mount", font=font(26), fill=MUTED)
    draw.text((1075, 640), f"{elements:,}", font=font(70, bold=True), fill=INK)
    draw.text((1080, 735), "DOM elements", font=font(26), fill=MUTED)
    y = round(mix(850, 610, min(1.0, t * 1.4)))
    draw.rounded_rectangle((1360, y, 1710, y + 85), radius=17, fill=BLUE)
    draw.text((1410, y + 26), "120-row window", font=font(23, bold=True), fill=WHITE)
    return canvas


def clean_ansi(text: str) -> str:
    return re.sub(r"\x1b\[[0-9;]*[A-Za-z]", "", text)


def actual_test_output() -> list[str]:
    env = {**os.environ, "NO_COLOR": "1"}
    result = subprocess.run(
        ["npm", "test"],
        cwd=ROOT,
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )
    text = clean_ansi(result.stdout + result.stderr).replace(str(ROOT), "tabnotes")
    lines = [line.rstrip() for line in text.splitlines() if line.strip()]
    useful = [line for line in lines if "test/" in line or "Test Files" in line or "Tests " in line or "Duration" in line]
    return useful[-18:]


def scene_11(scene: dict, t: float, d: float, test_lines: list[str]) -> Image.Image:
    canvas = Image.new("RGBA", (WIDTH, HEIGHT), PAPER)
    title(canvas, scene, "The demo itself found the last regression.")
    phase = t * 3
    if phase < 1:
        code_card(
            canvas,
            (110, 220, 1700, 670),
            "git log --oneline",
            [
                "d999dde  Reconcile tabs on restart after crash",
                "d8a55be  Fix close action refresh race",
                "4a0f7ea  Add reproducible submission assets",
                "a1c4635  Release v0.1.1",
                "",
                "The synthetic capture exercised the real extension.",
                "It found a race the original test suite missed.",
            ],
            highlight={1, 2},
            terminal=True,
        )
    elif phase < 2:
        code_card(
            canvas,
            (110, 220, 1700, 670),
            "test/background-core.test.js",
            [
                'it("archives a retained close action',
                '    after refresh races it to unmatched", () => {',
                '  const next = archiveClosedActionRecords(...);',
                '  expect(selected).toMatchObject({',
                '    status: "closed",',
                '    tabId: null,',
                '    retainedEver: true,',
                '  });',
                '});',
            ],
            highlight={0, 1, 4, 6},
            terminal=False,
        )
    else:
        lines = ["$ npm test", *test_lines]
        code_card(canvas, (110, 220, 1700, 670), "Actual test run", lines, highlight={len(lines) - 2}, terminal=True)
    return canvas.convert("RGB")


def scene_12(scene: dict, t: float, d: float) -> Image.Image:
    return tagline_card()


RENDERERS: dict[str, Callable] = {
    "01": scene_01,
    "02": scene_02,
    "08": scene_08,
    "09": scene_09,
    "10": scene_10,
    "12": scene_12,
}


def render_motion(scene: dict, target: Path, force: bool) -> None:
    if target.is_file() and target.stat().st_size and not force:
        print(f"skip {target.relative_to(ROOT)}")
        return
    base = scene_duration(scene)
    lead = transition_in(scene)
    total = base + lead
    target.parent.mkdir(parents=True, exist_ok=True)
    command = [
        "ffmpeg", "-hide_banner", "-v", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(target),
    ]
    test_lines = actual_test_output() if scene["id"] == "11" else []
    process = subprocess.Popen(command, stdin=subprocess.PIPE)
    assert process.stdin is not None
    frames = max(1, round(total * FPS))
    try:
        for index in range(frames):
            elapsed = index / FPS
            normalized = 0.0 if elapsed < lead else min(1.0, (elapsed - lead) / max(base, 0.001))
            if scene["id"] == "11":
                image = scene_11(scene, normalized, base, test_lines)
            else:
                image = RENDERERS[scene["id"]](scene, normalized, base)
            process.stdin.write(image.convert("RGB").tobytes())
    finally:
        process.stdin.close()
    if process.wait() != 0:
        raise RuntimeError(f"ffmpeg failed while rendering scene {scene['id']}")
    print(f"rendered {target.relative_to(ROOT)}")

def mux_segment(scene: dict, visual: Path, target: Path, *, product: bool, force: bool) -> None:
    if target.is_file() and target.stat().st_size and not force:
        print(f"skip {target.relative_to(ROOT)}")
        return
    base = scene_duration(scene)
    lead = transition_in(scene)
    total = base + lead
    target.parent.mkdir(parents=True, exist_ok=True)
    filters = [
        f"scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=decrease",
        f"pad={WIDTH}:{HEIGHT}:(ow-iw)/2:(oh-ih)/2:color={INK}",
        "setsar=1",
        f"fps={FPS}",
    ]
    if product and lead:
        filters.append(f"tpad=start_mode=clone:start_duration={lead:.6f}")
    filters.extend(["tpad=stop_mode=clone:stop_duration=2", f"trim=duration={total:.6f}", "setpts=PTS-STARTPTS"])
    command = ["ffmpeg", "-hide_banner", "-v", "error", "-y"]
    if product:
        command += ["-ss", "0.30"]
    command += [
        "-i", str(visual), "-vf", ",".join(filters), "-an", "-t", f"{total:.6f}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "18",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(target),
    ]
    run(command)
    print(f"built {target.relative_to(ROOT)}")

def stitch(scenes: list[dict], target: Path, force: bool) -> None:
    segment_paths = [SEGMENTS / f"{scene['id']}-{scene['slug']}.mp4" for scene in scenes]
    narration = AUDIO / "narration.mp3"
    captions = VIDEO / "captions.srt"
    dependencies = [*segment_paths, narration, captions]
    if target.is_file() and target.stat().st_size and not force and all(target.stat().st_mtime >= p.stat().st_mtime for p in dependencies):
        print(f"skip {target.relative_to(ROOT)}")
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    command = ["ffmpeg", "-hide_banner", "-v", "error", "-y"]
    for path in segment_paths:
        command += ["-i", str(path)]
    narration_index = len(segment_paths)
    captions_index = narration_index + 1
    command += ["-i", str(narration), "-i", str(captions)]

    filters: list[str] = []
    for index in range(len(segment_paths)):
        filters.append(f"[{index}:v]settb=AVTB,setpts=PTS-STARTPTS[vsrc{index}]")
    video_prev = "vsrc0"
    current_duration = scene_duration(scenes[0]) + transition_in(scenes[0])
    for index in range(1, len(scenes)):
        trans = transition_in(scenes[index])
        video_out = f"v{index}"
        if trans:
            offset = current_duration - trans
            filters.append(
                f"[{video_prev}][vsrc{index}]xfade=transition=fade:duration={trans:.3f}:offset={offset:.6f}[{video_out}]"
            )
            current_duration += scene_duration(scenes[index])
        else:
            filters.append(f"[{video_prev}][vsrc{index}]concat=n=2:v=1:a=0[{video_out}]")
            current_duration += scene_duration(scenes[index])
        video_prev = video_out

    total = sum(scene_duration(scene) for scene in scenes)
    first_spoken = next(index for index, scene in enumerate(scenes) if has_narration(scene))
    intro = sum(scene_duration(scene) for scene in scenes[:first_spoken])
    delay_ms = round(intro * 1000)
    filters.append(
        f"[{narration_index}:a]aresample=48000,aformat=channel_layouts=stereo,"
        f"adelay={delay_ms}|{delay_ms},apad,atrim=duration={total:.6f}[a]"
    )
    command += [
        "-filter_complex", ";".join(filters),
        "-map", f"[{video_prev}]", "-map", "[a]", "-map", f"{captions_index}:0",
        "-t", f"{total:.6f}",
        "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "160k", "-ar", "48000",
        "-c:s", "mov_text", "-metadata:s:s:0", "language=eng",
        "-metadata:s:s:0", "title=English", "-disposition:s:0", "default",
        "-movflags", "+faststart", str(target),
    ]
    run(command)
    print(f"stitched {target.relative_to(ROOT)}")

def verify(target: Path, scenes: list[dict]) -> None:
    probe = run(
        [
            "ffprobe", "-v", "error",
            "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate:stream_tags=language,title:stream_disposition=default",
            "-show_entries", "format=duration,size", "-of", "json", str(target),
        ],
        capture_output=True,
        text=True,
    )
    data = json.loads(probe.stdout)
    duration = float(data["format"]["duration"])
    expected = sum(scene_duration(scene) for scene in scenes)
    video = next(stream for stream in data["streams"] if stream["codec_type"] == "video")
    audio = next(stream for stream in data["streams"] if stream["codec_type"] == "audio")
    subtitle = next(stream for stream in data["streams"] if stream["codec_type"] == "subtitle")
    if (video.get("width"), video.get("height")) != (WIDTH, HEIGHT):
        raise RuntimeError(f"Unexpected final resolution: {video}")
    if duration >= 180:
        raise RuntimeError(f"Final video exceeds three minutes: {duration:.2f}s")
    if abs(duration - expected) > 0.8:
        raise RuntimeError(f"Final duration {duration:.2f}s differs from timeline {expected:.2f}s")
    if subtitle.get("codec_name") != "mov_text" or subtitle.get("tags", {}).get("language") != "eng":
        raise RuntimeError(f"Missing English closed-caption track: {subtitle}")
    print(
        f"verified {target.relative_to(ROOT)}: {duration:.2f}s, "
        f"{video['codec_name']} {WIDTH}x{HEIGHT} {video['r_frame_rate']}, "
        f"{audio['codec_name']}, captions={subtitle['codec_name']}, {int(data['format']['size'])} bytes"
    )

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    scenes = load_scenes()
    for scene in scenes:
        scene_id = str(scene["id"])
        if scene_id in MOTION_SCENES:
            visual = MOTION / f"{scene_id}-{scene['slug']}.mp4"
            render_motion(scene, visual, args.force)
            mux_segment(
                scene,
                visual,
                SEGMENTS / f"{scene_id}-{scene['slug']}.mp4",
                product=False,
                force=args.force,
            )
        elif scene_id in PRODUCT_SCENES:
            raw = RAW / f"{scene_id}-{scene['slug']}.webm"
            if not raw.is_file():
                raise RuntimeError(f"Missing Playwright recording: {raw}")
            mux_segment(
                scene,
                raw,
                SEGMENTS / f"{scene_id}-{scene['slug']}.mp4",
                product=True,
                force=args.force,
            )
        else:
            raise RuntimeError(f"No renderer for scene {scene_id}")
    final = FINAL / "tabnotes-build-week.mp4"
    stitch(scenes, final, args.force)
    verify(final, scenes)


if __name__ == "__main__":
    main()
