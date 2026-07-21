#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright>=1.55", "pyyaml>=6.0"]
# ///
"""Record the real v0.1.1 Tabnotes UI for product scenes.

The browser profile, release extraction, and pages are disposable and synthetic.
Each requested scene is recorded as its own WebM. Existing non-empty files are
left untouched unless --force is supplied.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

import yaml
from playwright.sync_api import BrowserContext, Page, Playwright, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
VIDEO = ROOT / "submission-assets" / "video"
AUDIO = VIDEO / "audio"
RAW = VIDEO / "raw"
PREPARE_PATH = ROOT / "submission-assets" / "scripts" / "prepare-video.py"
PRODUCT_SCENES = {"03", "04", "05", "06", "07"}


def load_prepare_module():
    spec = importlib.util.spec_from_file_location("tabnotes_prepare_video", PREPARE_PATH)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot import {PREPARE_PATH}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def duration(scene_id: str, slug: str) -> float:
    path = AUDIO / f"{scene_id}-{slug}.mp3"
    if not path.is_file():
        raise RuntimeError(f"Missing narration audio: {path}")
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


def load_scenes() -> dict[str, dict]:
    source = yaml.safe_load((VIDEO / "scenes.yaml").read_text())
    return {str(item["id"]): item for item in source["scenes"]}


def launch_context(
    playwright: Playwright,
    prepare,
    profile: Path,
    video_dir: Path,
) -> BrowserContext:
    configured = os.environ.get("TABNOTES_VIDEO_CHROMIUM")
    executable = Path(configured).expanduser() if configured else Path(playwright.chromium.executable_path)
    if not executable.is_file():
        subprocess.run([sys.executable, "-m", "playwright", "install", "chromium"], check=True)
        executable = Path(playwright.chromium.executable_path)
    return playwright.chromium.launch_persistent_context(
        str(profile),
        executable_path=str(executable),
        headless=True,
        viewport={"width": 1600, "height": 900},
        record_video_dir=str(video_dir),
        record_video_size={"width": 1600, "height": 900},
        args=[
            f"--disable-extensions-except={prepare.EXTENSION}",
            f"--load-extension={prepare.EXTENSION}",
            "--no-first-run",
            "--no-default-browser-check",
        ],
    )


def wait_status(prepare, panel: Page, record_id: str, status: str) -> None:
    deadline = time.monotonic() + 12
    while time.monotonic() < deadline:
        state = prepare.send(panel, {"type": "GET_STATE"})["state"]
        record = next((item for item in state["records"] if item["id"] == record_id), None)
        if record and record["status"] == status:
            panel.wait_for_timeout(250)
            return
        time.sleep(0.1)
    raise RuntimeError(f"{record_id} did not become {status}")


def add_recording_css(page: Page) -> None:
    page.add_style_tag(
        content="""
        *, *::before, *::after { transition-duration: 180ms !important; }
        body { background: #fffdf8 !important; }
        #video-scene-label {
          position: fixed; right: 18px; top: 14px; z-index: 99999;
          padding: 8px 13px; border-radius: 999px;
          background: rgba(24,33,47,.90); color: white;
          font: 600 14px/1.2 system-ui, sans-serif; letter-spacing: .02em;
          box-shadow: 0 5px 18px rgba(0,0,0,.18); pointer-events: none;
        }
        .video-highlight { outline: 4px solid #c44725 !important; outline-offset: 3px; }
        .video-highlight-row > td {
          background: #fff0e8 !important;
        }
        .video-highlight-row > td:first-child {
          box-shadow: inset 5px 0 0 #c44725;
        }
        """
    )


def label(page: Page, text: str) -> None:
    page.evaluate(
        """text => {
          let node = document.querySelector('#video-scene-label');
          if (!node) {
            node = document.createElement('div');
            node.id = 'video-scene-label';
            document.body.append(node);
          }
          node.textContent = text;
        }""",
        text,
    )


def reset_view(page: Page) -> None:
    page.locator("#global-search").fill("")
    page.locator('#status-filters [data-status="all"]').click()
    page.evaluate("() => window.scrollTo({top: 0, left: 0})")
    page.wait_for_timeout(350)


def scene_03(page: Page, seconds: float) -> None:
    label(page, "Every tab, with its context")
    reset_view(page)
    page.wait_for_timeout(900)
    header = page.locator("#table-host thead")
    header.hover()
    page.wait_for_timeout(800)
    page.evaluate(
        """async () => {
          const host = document.querySelector('#table-host');
          const max = Math.max(0, host.scrollWidth - host.clientWidth);
          for (let i = 0; i <= 36; i++) {
            host.scrollLeft = max * i / 36;
            await new Promise(r => setTimeout(r, 55));
          }
          for (let i = 36; i >= 0; i--) {
            host.scrollLeft = max * i / 36;
            await new Promise(r => setTimeout(r, 40));
          }
        }"""
    )
    page.wait_for_timeout(max(500, int((seconds - 5.2) * 1000)))


def scene_04(page: Page, seconds: float) -> None:
    label(page, "Search reaches Notes and Tags")
    reset_view(page)
    box = page.locator("#global-search")
    box.click()
    page.wait_for_timeout(650)
    box.press_sequentially("crash-safe", delay=160)
    page.wait_for_timeout(800)
    row = page.locator('tr[data-record-id="demo-record-02"]')
    if row.count() != 1:
        raise RuntimeError("Context search did not isolate demo-record-02")
    row.evaluate("node => node.classList.add('video-highlight-row')")
    page.wait_for_timeout(max(1000, int((seconds - 3.2) * 1000)))


def scene_05(prepare, page: Page, seconds: float) -> None:
    label(page, "Close the page. Keep the record.")
    reset_view(page)
    page.locator("#global-search").fill("Research resilient browser sessions")
    page.wait_for_timeout(700)
    prepare.send(
        page,
        {
            "type": "RUN_ACTION",
            "action": "close",
            "recordIds": ["demo-record-01"],
            "confirmed": True,
        },
    )
    wait_status(prepare, page, "demo-record-01", "closed")
    page.wait_for_timeout(1500)
    page.locator('tr[data-record-id="demo-record-01"] [data-title-action]').click()
    wait_status(prepare, page, "demo-record-01", "active")
    page.wait_for_timeout(max(1200, int((seconds - 4.8) * 1000)))


def scene_06(prepare, context: BrowserContext, page: Page, seconds: float) -> None:
    label(page, "Recover only when the evidence is unique")
    reset_view(page)
    page.locator('#status-filters [data-status="unmatched"]').click()
    page.wait_for_timeout(1500)
    for url in prepare.RECOVERY_URLS:
        restored = context.new_page()
        restored.goto(url, wait_until="domcontentloaded")
    page.wait_for_timeout(900)
    page.locator("#settings-button").click()
    page.wait_for_selector("#settings-dialog[open]")
    page.wait_for_timeout(900)
    page.locator("#reconcile-tabs").click()
    page.wait_for_timeout(1300)
    page.locator("#settings-dialog .dialog-head button").click()
    page.locator('#status-filters [data-status="all"]').click()
    page.locator("#global-search").fill("crash")
    page.wait_for_timeout(800)
    page.locator('tr[data-record-id="demo-record-23"]').evaluate(
        "node => node.classList.add('video-highlight-row')"
    )
    page.wait_for_timeout(max(1800, int((seconds - 7.2) * 1000)))


def scene_07(page: Page, seconds: float) -> None:
    label(page, "No page contents. No server. No account.")
    reset_view(page)
    page.evaluate("() => window.scrollTo({top: document.body.scrollHeight, behavior: 'smooth'})")
    page.wait_for_timeout(1300)
    controls = ["#export-json", "#export-tsv", "label.button.quiet", "#choose-tsv"]
    for selector in controls:
        node = page.locator(selector)
        if node.count():
            node.evaluate("node => node.classList.add('video-highlight')")
            node.hover()
            page.wait_for_timeout(800)
            node.evaluate("node => node.classList.remove('video-highlight')")
    page.wait_for_timeout(max(1000, int((seconds - 4.8) * 1000)))


def record_scene(prepare, playwright: Playwright, fixture: dict, scene: dict, target: Path) -> None:
    scene_id = str(scene["id"])
    seconds = duration(scene_id, scene["slug"])
    with tempfile.TemporaryDirectory(prefix=f"tabnotes-scene-{scene_id}-") as work:
        work_path = Path(work)
        video_dir = work_path / "video"
        video_dir.mkdir()
        context = launch_context(playwright, prepare, work_path / "profile", video_dir)
        try:
            worker = next(
                (worker for worker in context.service_workers if worker.url.endswith("/background.js")),
                None,
            ) or context.wait_for_event(
                "serviceworker",
                predicate=lambda worker: worker.url.endswith("/background.js"),
                timeout=15_000,
            )
            extension_id = worker.url.split("/")[2]
            prepare.open_synthetic_pages(context, fixture)
            setup = context.new_page()
            setup.goto(f"chrome-extension://{extension_id}/sidepanel.html", wait_until="domcontentloaded")
            setup.wait_for_selector("#table-host table")
            prepare.seed_fixture(setup, fixture)

            demo = context.new_page()
            video = demo.video
            demo.goto(f"chrome-extension://{extension_id}/sidepanel.html", wait_until="domcontentloaded")
            demo.wait_for_selector("#table-host table")
            demo.set_default_timeout(12_000)
            add_recording_css(demo)
            demo.wait_for_timeout(450)
            started = time.monotonic()
            if scene_id == "03":
                scene_03(demo, seconds)
            elif scene_id == "04":
                scene_04(demo, seconds)
            elif scene_id == "05":
                scene_05(prepare, demo, seconds)
            elif scene_id == "06":
                scene_06(prepare, context, demo, seconds)
            elif scene_id == "07":
                scene_07(demo, seconds)
            else:
                raise RuntimeError(f"Unsupported product scene {scene_id}")
            elapsed = time.monotonic() - started
            if elapsed < seconds + 0.7:
                demo.wait_for_timeout(int((seconds + 0.7 - elapsed) * 1000))
            demo.close()
            target.parent.mkdir(parents=True, exist_ok=True)
            video.save_as(target)
        finally:
            context.close()
    print(f"recorded {target.relative_to(ROOT)}", flush=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("scene", nargs="*", help="scene IDs; defaults to all product scenes")
    parser.add_argument("--force", action="store_true")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    scenes = load_scenes()
    requested = set(args.scene or sorted(PRODUCT_SCENES))
    unsupported = requested - PRODUCT_SCENES
    if unsupported:
        raise RuntimeError(f"Not Playwright product scenes: {sorted(unsupported)}")
    pending = []
    for scene_id in sorted(requested):
        scene = scenes[scene_id]
        target = RAW / f"{scene_id}-{scene['slug']}.webm"
        if target.is_file() and target.stat().st_size > 0 and not args.force:
            print(f"skip {target.relative_to(ROOT)}")
        else:
            pending.append(scene_id)
    if not pending:
        return

    prepare = load_prepare_module()
    prepare.clean_workspace()
    prepare.WORKSPACE.mkdir(parents=True, exist_ok=True)
    archive = prepare.obtain_release(None)
    prepare.extract_release(archive)
    fixture = json.loads((prepare.DEMO / "demo-backup.json").read_text())
    server = prepare.start_server()
    try:
        with sync_playwright() as playwright:
            for scene_id in pending:
                scene = scenes[scene_id]
                target = RAW / f"{scene_id}-{scene['slug']}.webm"
                if target.exists():
                    target.unlink()
                record_scene(prepare, playwright, fixture, scene, target)
    finally:
        server.shutdown()
        server.server_close()
        prepare.clean_workspace()


if __name__ == "__main__":
    main()
