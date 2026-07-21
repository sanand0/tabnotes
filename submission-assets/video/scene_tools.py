#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pyyaml>=6.0.2"]
# ///
"""Render Tabnotes TTS inputs, timings, captions, and scene documentation."""

from __future__ import annotations

import argparse
import csv
from dataclasses import dataclass
import io
import json
from pathlib import Path
import re
import subprocess

import yaml

ROOT = Path(__file__).resolve().parent
SCENES_FILE = ROOT / "scenes.yaml"
INPUT_DIR = ROOT / "tts-input"
AUDIO_DIR = ROOT / "audio"
SCRIPT_FILE = ROOT / "scene-script.md"
CAPTIONS_FILE = ROOT / "captions.srt"


@dataclass(frozen=True)
class Scene:
    id: str
    slug: str
    title: str
    visual: str
    narration: str
    duration_seconds: float | None
    transition_in: float

    @property
    def stem(self) -> str:
        return f"{self.id}-{self.slug}"

    @property
    def has_narration(self) -> bool:
        return bool(self.narration)


def write_if_changed(path: Path, content: str) -> None:
    if path.is_file() and path.read_text(encoding="utf-8") == content:
        return
    path.write_text(content, encoding="utf-8")


def load() -> tuple[dict, list[Scene]]:
    config = yaml.safe_load(SCENES_FILE.read_text(encoding="utf-8"))
    scenes = [
        Scene(
            id=str(item["id"]),
            slug=str(item["slug"]),
            title=str(item["title"]),
            visual=str(item["visual"]).strip(),
            narration=" ".join(str(item.get("narration", "")).split()),
            duration_seconds=(
                float(item["duration_seconds"])
                if item.get("duration_seconds") is not None
                else None
            ),
            transition_in=float(item.get("transition_in", 0)),
        )
        for item in config["scenes"]
    ]
    if not scenes:
        raise SystemExit("No scenes found")
    if len({scene.id for scene in scenes}) != len(scenes):
        raise SystemExit("Scene IDs must be unique")
    if len({scene.stem for scene in scenes}) != len(scenes):
        raise SystemExit("Scene stems must be unique")
    for scene in scenes:
        if not scene.has_narration and not scene.duration_seconds:
            raise SystemExit(f"Silent scene {scene.id} needs duration_seconds")
        if scene.transition_in < 0:
            raise SystemExit(f"Scene {scene.id} has a negative transition")
    return config, scenes


def media_duration(path: Path) -> float | None:
    if not path.is_file():
        return None
    result = subprocess.run(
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
        check=True,
        capture_output=True,
        text=True,
    )
    return float(result.stdout.strip())


def scene_duration(scene: Scene) -> float | None:
    if scene.has_narration:
        return media_duration(AUDIO_DIR / f"{scene.stem}.mp3")
    return scene.duration_seconds


def timestamp(seconds: float) -> str:
    minutes, secs = divmod(seconds, 60)
    return f"{int(minutes):02d}:{secs:04.1f}"


def srt_timestamp(seconds: float) -> str:
    milliseconds = max(0, round(seconds * 1000))
    hours, remainder = divmod(milliseconds, 3_600_000)
    minutes, remainder = divmod(remainder, 60_000)
    secs, millis = divmod(remainder, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"


def speech_bounds(path: Path, seconds: float) -> tuple[float, float]:
    result = subprocess.run(
        [
            "ffmpeg",
            "-hide_banner",
            "-i",
            str(path),
            "-af",
            "silencedetect=noise=-45dB:d=0.12",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    starts = [float(value) for value in re.findall(r"silence_start: ([0-9.]+)", result.stderr)]
    ends = [float(value) for value in re.findall(r"silence_end: ([0-9.]+)", result.stderr)]
    speech_start = ends[0] if starts and starts[0] <= 0.02 and ends else 0.0
    speech_end = seconds
    if starts and ends and ends[-1] >= seconds - 0.08:
        speech_end = starts[-1]
    if speech_end <= speech_start + 0.2:
        return 0.0, seconds
    return speech_start, speech_end


def caption_chunks(text: str, max_chars: int = 72) -> list[str]:
    sentences = re.split(r"(?<=[.!?])\s+", text.strip())
    chunks: list[str] = []
    current = ""
    for sentence in sentences:
        candidate = f"{current} {sentence}".strip()
        if current and len(candidate) > max_chars:
            chunks.append(current)
            current = sentence
        else:
            current = candidate
    if current:
        chunks.append(current)
    final: list[str] = []
    for chunk in chunks:
        if len(chunk) <= max_chars + 15:
            final.append(chunk)
            continue
        words = chunk.split()
        current = ""
        for word in words:
            candidate = f"{current} {word}".strip()
            if current and len(candidate) > max_chars:
                final.append(current)
                current = word
            else:
                current = candidate
        if current:
            final.append(current)
    return final


def write_captions(scenes: list[Scene], durations: dict[str, float]) -> None:
    cursor = 0.0
    index = 1
    blocks: list[str] = []
    for scene in scenes:
        seconds = durations[scene.stem]
        if scene.has_narration:
            chunks = caption_chunks(scene.narration)
            weights = [max(1, len(chunk.replace(" ", ""))) for chunk in chunks]
            total_weight = sum(weights)
            speech_start, speech_end = speech_bounds(AUDIO_DIR / f"{scene.stem}.mp3", seconds)
            speech_duration = speech_end - speech_start
            local = cursor + speech_start
            for position, (chunk, weight) in enumerate(zip(chunks, weights)):
                share = speech_duration * weight / total_weight
                end = cursor + speech_end if position == len(chunks) - 1 else local + share
                blocks.extend(
                    [
                        str(index),
                        f"{srt_timestamp(local)} --> {srt_timestamp(end)}",
                        chunk,
                        "",
                    ]
                )
                index += 1
                local = end
        cursor += seconds
    write_if_changed(CAPTIONS_FILE, "\n".join(blocks).rstrip() + "\n")


def render() -> None:
    config, scenes = load()
    INPUT_DIR.mkdir(parents=True, exist_ok=True)
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    expected_inputs: set[Path] = set()

    for scene in scenes:
        input_path = INPUT_DIR / f"{scene.stem}.md"
        audio_path = AUDIO_DIR / f"{scene.stem}.mp3"
        if not scene.has_narration:
            input_path.unlink(missing_ok=True)
            audio_path.unlink(missing_ok=True)
            continue
        expected_inputs.add(input_path)
        markdown = (
            "---\n"
            "speakers:\n"
            f"  {config['speaker']}: {config['voice']}\n"
            f"scene: {scene.id}\n"
            f"title: {json.dumps(scene.title)}\n"
            "---\n\n"
            f"{config['speaker']}: {scene.narration}\n"
        )
        write_if_changed(input_path, markdown)

    for path in INPUT_DIR.glob("[0-9][0-9]-*.md"):
        if path not in expected_inputs:
            path.unlink()

    write_scene_script(config, scenes)


def write_scene_script(config: dict, scenes: list[Scene]) -> None:
    measured = {scene.stem: scene_duration(scene) for scene in scenes}
    cursor = 0.0
    lines = [
        "# Scene-by-scene video script",
        "",
        f"Voice: `{config['voice']}`. Model: `{config['model']}`.",
        "",
        "Times below use generated narration durations and configured silent-card durations.",
        "",
    ]
    for scene in scenes:
        seconds = measured[scene.stem]
        if seconds is None:
            timing = "pending"
        else:
            start = cursor
            cursor += seconds
            timing = f"{timestamp(start)} to {timestamp(cursor)} ({seconds:.2f}s)"
        audio = f"`{scene.stem}.mp3`" if scene.has_narration else "silent"
        narration = scene.narration if scene.has_narration else "_(Silence.)_"
        lines.extend(
            [
                f"## {scene.id}. {scene.title}",
                "",
                f"Audio: {audio} - {timing}",
                "",
                f"Transition in: {scene.transition_in:.2f}s",
                "",
                "Visual:",
                "",
                scene.visual,
                "",
                "Narration:",
                "",
                f"> {narration}",
                "",
            ]
        )
    if all(value is not None for value in measured.values()):
        lines.extend([f"Total video timeline: **{timestamp(cursor)} ({cursor:.2f}s)**", ""])
    write_if_changed(SCRIPT_FILE, "\n".join(lines).rstrip() + "\n")


def measure() -> None:
    config, scenes = load()
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    rows = []
    durations: dict[str, float] = {}
    cursor = 0.0
    concat_lines = []
    for scene in scenes:
        seconds = scene_duration(scene)
        if seconds is None:
            raise SystemExit(f"Missing audio: {AUDIO_DIR / f'{scene.stem}.mp3'}")
        durations[scene.stem] = seconds
        start = cursor
        cursor += seconds
        audio_name = f"{scene.stem}.mp3" if scene.has_narration else "(silent)"
        rows.append(
            {
                "scene": scene.id,
                "slug": scene.slug,
                "title": scene.title,
                "start_seconds": f"{start:.3f}",
                "duration_seconds": f"{seconds:.3f}",
                "end_seconds": f"{cursor:.3f}",
                "transition_in_seconds": f"{scene.transition_in:.3f}",
                "start": timestamp(start),
                "end": timestamp(cursor),
                "audio": audio_name,
            }
        )
        if scene.has_narration:
            concat_lines.append(f"file '{scene.stem}.mp3'")

    handle = io.StringIO(newline="")
    writer = csv.DictWriter(handle, fieldnames=rows[0].keys(), delimiter="\t")
    writer.writeheader()
    writer.writerows(rows)
    write_if_changed(AUDIO_DIR / "timings.tsv", handle.getvalue())
    write_if_changed(AUDIO_DIR / "concat.txt", "\n".join(concat_lines) + "\n")
    write_captions(scenes, durations)
    write_scene_script(config, scenes)
    print(f"Measured {len(rows)} scenes: {timestamp(cursor)} ({cursor:.2f}s)")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["render", "measure"])
    args = parser.parse_args()
    if args.command == "render":
        render()
    else:
        measure()


if __name__ == "__main__":
    main()
