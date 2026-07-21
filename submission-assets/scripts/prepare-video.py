#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright>=1.55"]
# ///
"""Prepare a persistent, isolated Tabnotes v0.1.1 video environment."""

from __future__ import annotations

import argparse
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import threading
from urllib.parse import urlparse
from urllib.request import urlopen
import zipfile

from playwright.sync_api import BrowserContext, Page, Playwright, sync_playwright


ROOT = Path(__file__).resolve().parents[2]
DEMO = ROOT / "submission-assets" / "demo"
VERSION = "0.1.1"
RELEASE_URL = (
    "https://github.com/sanand0/tabnotes/releases/download/v0.1.1/tabnotes-v0.1.1.zip"
)
RELEASE_SHA256 = "ea5a444ebdebe9bbb355c7d2809256fa160a8073d827394945f8e93f3b3955df"
WORKSPACE = Path("/tmp/tabnotes-video-v0.1.1")
PROFILE = WORKSPACE / "profile"
EXTENSION = WORKSPACE / "extension"
DOWNLOADED_ZIP = WORKSPACE / "tabnotes-v0.1.1.zip"
RECOVERY_URLS = [
    "http://workshop.localhost:4173/workshop/restored-outline.html",
    "http://research.localhost:4173/research/crash-session.html",
]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, _format: str, *_args: object) -> None:
        pass


def send(page: Page, message: dict) -> dict:
    """Send a production runtime message and require a successful response."""
    response = page.evaluate(
        "async message => await chrome.runtime.sendMessage(message)", message
    )
    if not response or response.get("ok") is False:
        raise RuntimeError((response or {}).get("error", "Extension message failed"))
    return response


def clean_workspace() -> None:
    """Delete only the fixed, task-owned workspace under /tmp."""
    resolved = WORKSPACE.resolve()
    if resolved != Path("/tmp/tabnotes-video-v0.1.1"):
        raise RuntimeError(f"Refusing to clean unexpected path: {resolved}")
    if resolved.exists():
        shutil.rmtree(resolved)


def obtain_release(local_zip: Path | None) -> Path:
    """Return the release ZIP after checking its pinned public digest."""
    if local_zip:
        archive = local_zip.expanduser().resolve()
        if not archive.is_file():
            raise RuntimeError(f"Release ZIP not found: {archive}")
    else:
        WORKSPACE.mkdir(parents=True, exist_ok=True)
        print(f"Downloading exact v{VERSION} release from {RELEASE_URL}", flush=True)
        with urlopen(RELEASE_URL, timeout=60) as response:
            DOWNLOADED_ZIP.write_bytes(response.read())
        archive = DOWNLOADED_ZIP
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    if digest != RELEASE_SHA256:
        raise RuntimeError(
            "Release ZIP SHA-256 mismatch: "
            f"expected {RELEASE_SHA256}, received {digest}"
        )
    return archive


def extract_release(archive: Path) -> dict:
    """Safely extract the pinned release and verify its manifest version."""
    if EXTENSION.exists():
        shutil.rmtree(EXTENSION)
    EXTENSION.mkdir(parents=True)
    with zipfile.ZipFile(archive) as bundle:
        for member in bundle.infolist():
            target = (EXTENSION / member.filename).resolve()
            if (
                EXTENSION.resolve() not in target.parents
                and target != EXTENSION.resolve()
            ):
                raise RuntimeError(f"Unsafe path in release ZIP: {member.filename}")
        bundle.extractall(EXTENSION)
    manifest_path = EXTENSION / "manifest.json"
    if not manifest_path.is_file():
        raise RuntimeError("Release ZIP has no manifest.json at its root")
    manifest = json.loads(manifest_path.read_text())
    if manifest.get("version") != VERSION:
        raise RuntimeError(
            f"Expected manifest version {VERSION}, received {manifest.get('version')}"
        )
    return manifest


def start_server() -> ThreadingHTTPServer:
    """Serve original synthetic pages on the fixed storyboard port."""
    handler = lambda *args, **kwargs: QuietHandler(  # noqa: E731
        *args, directory=str(DEMO / "pages"), **kwargs
    )
    server = ThreadingHTTPServer(("127.0.0.1", 4173), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def open_synthetic_pages(context: BrowserContext, fixture: dict) -> dict[str, Page]:
    """Open the eight active records used at the start of the storyboard."""
    opened: dict[str, Page] = {}
    for record in fixture["records"][:8]:
        page = context.new_page()
        page.goto(record["lastKnown"]["url"], wait_until="domcontentloaded")
        if page.title() != record["lastKnown"]["title"]:
            raise RuntimeError(f"Unexpected synthetic page title: {page.title()}")
        opened[record["id"]] = page
    for page in context.pages:
        if page.url == "about:blank" and len(context.pages) > 1:
            page.close()
    return opened


def seed_fixture(panel: Page, fixture: dict) -> dict:
    """Import the fixture through the same production message path as capture.py."""
    live_tabs = panel.evaluate(
        "async () => (await chrome.tabs.query({})).map("
        "({id,url,title,windowId,index,groupId}) => "
        "({id,url,title,windowId,index,groupId}))"
    )
    by_url = {tab["url"]: tab for tab in live_tabs}
    runtime_fixture = json.loads(json.dumps(fixture))
    for record in runtime_fixture["records"][:8]:
        tab = by_url.get(record["lastKnown"]["url"])
        if not tab or tab["title"] != record["lastKnown"]["title"]:
            raise RuntimeError(f"Synthetic tab unavailable: {record['id']}")
        record["tabId"] = tab["id"]
        record["lastKnown"].update(
            {
                "windowId": tab["windowId"],
                "index": tab["index"],
                "groupId": tab["groupId"],
            }
        )
    current = send(panel, {"type": "GET_STATE"})["state"]
    for field_id in ("notes", "tags"):
        existing = next(field for field in current["fields"] if field["id"] == field_id)
        index = next(
            index
            for index, field in enumerate(runtime_fixture["fields"])
            if field["id"] == field_id
        )
        runtime_fixture["fields"][index] = existing
    if current["records"]:
        send(
            panel,
            {
                "type": "RUN_ACTION",
                "action": "delete",
                "recordIds": [record["id"] for record in current["records"]],
                "confirmed": True,
            },
        )
    imported = send(
        panel, {"type": "IMPORT_JSON", "content": json.dumps(runtime_fixture)}
    )
    if imported.get("conflicts"):
        raise RuntimeError(f"Live fixture import conflicts: {imported['conflicts']}")
    panel.wait_for_timeout(600)
    for _attempt in range(3):
        state = send(panel, {"type": "GET_STATE"})["state"]
        extras = [
            record["id"]
            for record in state["records"]
            if not record["id"].startswith("demo-record-")
        ]
        if not extras:
            break
        send(
            panel,
            {
                "type": "RUN_ACTION",
                "action": "delete",
                "recordIds": extras,
                "confirmed": True,
            },
        )
        panel.wait_for_timeout(500)
    state = send(panel, {"type": "GET_STATE"})["state"]
    demo_records = [
        record for record in state["records"] if record["id"].startswith("demo-record-")
    ]
    counts = {
        status: sum(record["status"] == status for record in demo_records)
        for status in ("active", "closed", "unmatched")
    }
    if counts != {"active": 8, "closed": 12, "unmatched": 4}:
        raise RuntimeError(f"Live fixture reconciliation failed: {counts}")
    expected_ids = {record["id"] for record in fixture["records"]}
    actual_ids = {record["id"] for record in demo_records}
    if actual_ids != expected_ids:
        raise RuntimeError("The browser contains records outside the synthetic fixture")
    extras = [record for record in state["records"] if record not in demo_records]
    if len(extras) != 1 or not extras[0]["lastKnown"]["url"].endswith(
        "/sidepanel.html"
    ):
        raise RuntimeError("Unexpected non-synthetic record in isolated profile")
    return state


def launch_context(playwright: Playwright, *, headless: bool) -> BrowserContext:
    """Launch Chromium with only the extracted release extension enabled."""
    configured = os.environ.get("TABNOTES_VIDEO_CHROMIUM")
    executable = (
        Path(configured).expanduser()
        if configured
        else Path(playwright.chromium.executable_path)
    )
    if configured and not (executable.is_file() and os.access(executable, os.X_OK)):
        raise RuntimeError(f"TABNOTES_VIDEO_CHROMIUM is not executable: {executable}")
    if not executable.is_file():
        print("Installing the matching Playwright Chromium build...", flush=True)
        subprocess.run(
            [sys.executable, "-m", "playwright", "install", "chromium"], check=True
        )
    if not (executable.is_file() and os.access(executable, os.X_OK)):
        raise RuntimeError("Playwright Chromium installation did not produce a browser")
    return playwright.chromium.launch_persistent_context(
        str(PROFILE),
        executable_path=str(executable),
        headless=headless,
        viewport={"width": 1440, "height": 900},
        args=[
            f"--disable-extensions-except={EXTENSION}",
            f"--load-extension={EXTENSION}",
            "--no-first-run",
            "--no-default-browser-check",
        ],
    )


def open_actual_side_panel(panel: Page) -> None:
    """Use a trusted click to open Chrome's real side panel for recording."""
    window_id = panel.evaluate("async () => (await chrome.windows.getCurrent()).id")
    panel.evaluate(
        """windowId => {
            const button = document.createElement('button');
            button.id = 'prepare-video-open-panel';
            button.textContent = 'Open recording side panel';
            button.style.cssText = 'position:fixed;inset:8px auto auto 8px;z-index:99999';
            window.__prepareVideoPanelResult = null;
            button.addEventListener('click', async () => {
              try {
                await chrome.sidePanel.open({windowId});
                window.__prepareVideoPanelResult = 'opened';
              } catch (error) {
                window.__prepareVideoPanelResult = String(error);
              }
            });
            document.body.append(button);
        }""",
        window_id,
    )
    panel.locator("#prepare-video-open-panel").click()
    panel.wait_for_function("() => window.__prepareVideoPanelResult !== null")
    result = panel.evaluate("() => window.__prepareVideoPanelResult")
    panel.locator("#prepare-video-open-panel").evaluate("button => button.remove()")
    if result != "opened":
        raise RuntimeError(f"Chrome refused to open the recording side panel: {result}")


def verify_browser(context: BrowserContext, panel: Page, extension_id: str) -> None:
    """Prove the loaded build and every visible page belong to this demo."""
    loaded_version = panel.evaluate("() => chrome.runtime.getManifest().version")
    if loaded_version != VERSION:
        raise RuntimeError(f"Browser loaded Tabnotes {loaded_version}, not {VERSION}")
    allowed_extension = f"chrome-extension://{extension_id}/"
    for page in context.pages:
        if page.url.startswith(allowed_extension):
            continue
        parsed = urlparse(page.url)
        if parsed.scheme == "http" and (parsed.hostname or "").endswith(".localhost"):
            if parsed.port == 4173:
                continue
        raise RuntimeError(f"Unexpected non-synthetic browser page: {page.url}")


def run_demo(*, headless: bool, wait: bool, cleanup_on_exit: bool) -> None:
    fixture = json.loads((DEMO / "demo-backup.json").read_text())
    server = start_server()
    try:
        with sync_playwright() as playwright:
            context = launch_context(playwright, headless=headless)
            try:
                worker = next(
                    (
                        worker
                        for worker in context.service_workers
                        if worker.url.endswith("/background.js")
                    ),
                    None,
                ) or context.wait_for_event(
                    "serviceworker",
                    predicate=lambda worker: worker.url.endswith("/background.js"),
                    timeout=15_000,
                )
                extension_id = worker.url.split("/")[2]
                opened = open_synthetic_pages(context, fixture)
                panel = context.new_page()
                panel.goto(
                    f"chrome-extension://{extension_id}/sidepanel.html",
                    wait_until="domcontentloaded",
                )
                panel.wait_for_selector("#table-host table")
                panel.set_default_timeout(10_000)
                state = seed_fixture(panel, fixture)
                setup_record_id = next(
                    record["id"]
                    for record in state["records"]
                    if not record["id"].startswith("demo-record-")
                )
                panel.locator("#global-search").fill("localhost")
                panel.locator('#status-filters [data-status="active"]').click()
                if panel.locator("#table-host tr[data-record-id]").count() != 8:
                    raise RuntimeError(
                        "The visible table is not limited to synthetic data"
                    )
                verify_browser(context, panel, extension_id)
                open_actual_side_panel(panel)
                send(
                    panel,
                    {
                        "type": "RUN_ACTION",
                        "action": "delete",
                        "recordIds": [setup_record_id],
                        "confirmed": True,
                    },
                )
                panel.close()
                opened["demo-record-01"].bring_to_front()
                opened["demo-record-01"].wait_for_timeout(300)
                final_state = worker.evaluate(
                    """async () => await new Promise((resolve, reject) => {
                      const databaseRequest = indexedDB.open('tabnotes', 1);
                      databaseRequest.onerror = () => reject(databaseRequest.error);
                      databaseRequest.onsuccess = () => {
                        const database = databaseRequest.result;
                        const request = database.transaction('key-value')
                          .objectStore('key-value').get('state');
                        request.onerror = () => reject(request.error);
                        request.onsuccess = () => resolve(request.result);
                      };
                    })"""
                )
                expected_ids = {record["id"] for record in fixture["records"]}
                if {record["id"] for record in final_state["records"]} != expected_ids:
                    raise RuntimeError(
                        "The prepared profile contains non-fixture records"
                    )
                urls = [record["lastKnown"]["url"] for record in fixture["records"][:8]]
                print(
                    "\nIsolated recording environment is ready and verified.",
                    flush=True,
                )
                print(f"Profile:   {PROFILE}", flush=True)
                print(f"Extension: {EXTENSION}", flush=True)
                print(f"Build:     v{VERSION} ({RELEASE_SHA256})", flush=True)
                print("Synthetic pages:", flush=True)
                for url in urls:
                    print(f"  {url}", flush=True)
                print("Recovery shot (open only at 1:22):", flush=True)
                for url in RECOVERY_URLS:
                    print(f"  {url}", flush=True)
                print(
                    "\nReview submission-assets/video/scene-script.md before recording. "
                    "Do not open another browser profile.",
                    flush=True,
                )
                if wait:
                    try:
                        input(
                            "Press Enter to stop the browser and server "
                            "(profile is kept): "
                        )
                    except (EOFError, KeyboardInterrupt):
                        print(
                            "\nStopping browser and server; profile is kept.",
                            flush=True,
                        )
            finally:
                context.close()
    finally:
        server.shutdown()
        server.server_close()
        if cleanup_on_exit:
            clean_workspace()
            print(f"Cleaned {WORKSPACE}", flush=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Prepare an isolated, persistent Tabnotes v0.1.1 video profile."
    )
    parser.add_argument(
        "release_zip",
        nargs="?",
        type=Path,
        help="local tabnotes-v0.1.1.zip; downloads the public release when omitted",
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="delete the task-owned /tmp workspace before preparing a fresh rehearsal",
    )
    parser.add_argument(
        "--cleanup",
        action="store_true",
        help="delete the task-owned /tmp workspace and exit",
    )
    parser.add_argument(
        "--cleanup-on-exit",
        action="store_true",
        help="delete the task-owned workspace after the browser closes",
    )
    parser.add_argument(
        "--test",
        action="store_true",
        help="verify setup and exit without waiting for input",
    )
    parser.add_argument(
        "--headless",
        action="store_true",
        help="use only for automated validation; recording is headed by default",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if args.cleanup:
        clean_workspace()
        print(f"Cleaned {WORKSPACE}")
        return
    local_zip = args.release_zip.expanduser().resolve() if args.release_zip else None
    if local_zip and (local_zip == WORKSPACE or WORKSPACE in local_zip.parents):
        raise RuntimeError("Place a supplied release ZIP outside the task workspace")
    if args.reset:
        clean_workspace()
    WORKSPACE.mkdir(parents=True, exist_ok=True)
    archive = obtain_release(local_zip)
    manifest = extract_release(archive)
    print(f"Verified release manifest: {manifest['name']} {manifest['version']}")
    run_demo(
        headless=args.headless,
        wait=not args.test,
        cleanup_on_exit=args.cleanup_on_exit,
    )


if __name__ == "__main__":
    main()
