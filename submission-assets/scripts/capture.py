#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright>=1.55"]
# ///
"""Capture the functioning extension in a disposable Chrome profile."""

from __future__ import annotations

import base64
import json
import os
from pathlib import Path
import tempfile
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import BrowserContext, Page, sync_playwright


ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "submission-assets"
DEMO = ASSETS / "demo"
SOURCE = ASSETS / "source"
CHROMIUM = Path(
    os.environ.get(
        "TABNOTES_CAPTURE_CHROMIUM",
        str(
            Path.home()
            / ".local/share/playwright-browsers/chromium-1228/chrome-linux64/chrome"
        ),
    )
)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, _format: str, *_args: object) -> None:
        pass


def send(page: Page, message: dict) -> dict:
    response = page.evaluate(
        "async message => await chrome.runtime.sendMessage(message)", message
    )
    if not response or response.get("ok") is False:
        raise RuntimeError((response or {}).get("error", "Extension message failed"))
    return response


def screenshot(page: Page, name: str) -> None:
    session = page.context.new_cdp_session(page)
    result = session.send(
        "Page.captureScreenshot",
        {"format": "png", "captureBeyondViewport": False, "fromSurface": True},
    )
    (SOURCE / name).write_bytes(base64.b64decode(result["data"]))
    session.detach()
    print(f"Captured {name}", flush=True)


def wait_record_status(panel: Page, record_id: str, status: str) -> None:
    deadline = time.monotonic() + 10
    record = None
    while time.monotonic() < deadline:
        state = send(panel, {"type": "GET_STATE"})["state"]
        record = next(
            (item for item in state["records"] if item["id"] == record_id), None
        )
        if record and record["status"] == status:
            panel.wait_for_timeout(150)
            return
        time.sleep(0.1)
    live_tabs = panel.evaluate(
        "async () => (await chrome.tabs.query({})).map(({id,url,title}) => ({id,url,title}))"
    )
    raise RuntimeError(
        f"{record_id} did not become {status}; final={record}; live_tabs={live_tabs}"
    )


def open_synthetic_pages(context: BrowserContext, fixture: dict) -> dict[str, Page]:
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


def seed_fixture(panel: Page, fixture: dict) -> None:
    live_tabs = panel.evaluate(
        "async () => (await chrome.tabs.query({})).map(({id,url,title,windowId,index,groupId}) => ({id,url,title,windowId,index,groupId}))"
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
    state = send(panel, {"type": "GET_STATE"})["state"]
    extras = [
        record["id"]
        for record in state["records"]
        if not record["id"].startswith("demo-record-")
    ]
    if extras:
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
    counts = {
        status: sum(
            record["id"].startswith("demo-record-") and record["status"] == status
            for record in state["records"]
        )
        for status in ("active", "closed", "unmatched")
    }
    if counts != {"active": 8, "closed": 12, "unmatched": 4}:
        raise RuntimeError(f"Live fixture reconciliation failed: {counts}")


def run_capture(context: BrowserContext, extension_id: str, fixture: dict) -> None:
    opened = open_synthetic_pages(context, fixture)
    panel = context.new_page()
    panel.set_viewport_size({"width": 1440, "height": 900})
    panel.goto(
        f"chrome-extension://{extension_id}/sidepanel.html",
        wait_until="domcontentloaded",
    )
    panel.wait_for_selector("#table-host table")
    panel.set_default_timeout(10_000)
    panel.add_style_tag(
        content="*,*::before,*::after{animation:none!important;transition:none!important}"
    )
    panel.on("dialog", lambda dialog: dialog.accept())
    seed_fixture(panel, fixture)
    panel.locator("#global-search").fill("")
    panel.locator('#status-filters [data-status="all"]').click()
    screenshot(panel, "overview.png")
    panel.locator('#status-filters [data-status="active"]').click()
    screenshot(panel, "working-memory.png")
    panel.locator('#status-filters [data-status="all"]').click()

    panel.locator("#global-search").fill("crash-safe")
    panel.wait_for_timeout(200)
    if panel.locator('tr[data-record-id="demo-record-02"]').count() != 1:
        raise RuntimeError("Context-only search did not find demo-record-02")
    screenshot(panel, "context-search.png")

    panel.locator("#global-search").fill("Research resilient browser sessions")
    send(
        panel,
        {
            "type": "RUN_ACTION",
            "action": "close",
            "recordIds": ["demo-record-01"],
            "confirmed": True,
        },
    )
    wait_record_status(panel, "demo-record-01", "closed")
    screenshot(panel, "retention-closed.png")
    panel.locator('tr[data-record-id="demo-record-01"] [data-title-action]').click()
    wait_record_status(panel, "demo-record-01", "active")
    screenshot(panel, "retention-reopened.png")

    panel.locator("#global-search").fill("")
    panel.locator('#status-filters [data-status="unmatched"]').click()
    panel.wait_for_timeout(150)
    screenshot(panel, "recovery-before.png")

    for url in [
        "http://workshop.localhost:4173/workshop/restored-outline.html",
        "http://research.localhost:4173/research/crash-session.html",
    ]:
        page = context.new_page()
        page.goto(url, wait_until="domcontentloaded")
    panel.wait_for_timeout(500)
    panel.locator("#settings-button").click()
    panel.wait_for_selector("#settings-dialog[open]")
    screenshot(panel, "settings.png")
    panel.locator("#reconcile-tabs").click()
    panel.wait_for_timeout(400)
    panel.locator("#settings-dialog .dialog-head button").click()
    panel.locator('#status-filters [data-status="all"]').click()
    panel.locator("#global-search").fill("crash")
    panel.wait_for_timeout(150)
    screenshot(panel, "recovery-after.png")

    panel.locator("#global-search").fill("")
    panel.locator('#status-filters [data-status="active"]').click()
    visible = panel.locator("#table-host tr[data-status=active] [data-select-row]")
    if visible.count() < 3:
        raise RuntimeError("Fewer than three active rows are visible for bulk capture")
    for index in range(3):
        visible.nth(index).check()
    panel.locator("#bulk-action").select_option("keep")
    screenshot(panel, "actions-fields.png")
    print("Capture complete", flush=True)

    for page in opened.values():
        if not page.is_closed():
            page.close()


def main() -> None:
    if not CHROMIUM.is_file():
        raise RuntimeError("Set TABNOTES_CAPTURE_CHROMIUM to a Chromium executable")
    SOURCE.mkdir(parents=True, exist_ok=True)
    fixture = json.loads((DEMO / "demo-backup.json").read_text())
    handler = lambda *args, **kwargs: QuietHandler(  # noqa: E731
        *args, directory=str(DEMO / "pages"), **kwargs
    )
    server = ThreadingHTTPServer(("127.0.0.1", 4173), handler)
    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()
    with tempfile.TemporaryDirectory(prefix="tabnotes-submission-profile-") as profile:
        with sync_playwright() as playwright:
            context = playwright.chromium.launch_persistent_context(
                profile,
                executable_path=str(CHROMIUM),
                headless=True,
                viewport={"width": 1440, "height": 900},
                args=[
                    f"--disable-extensions-except={ROOT}",
                    f"--load-extension={ROOT}",
                ],
            )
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
            )
            extension_id = worker.url.split("/")[2]
            print(f"Loaded Tabnotes {extension_id} in isolated {profile}", flush=True)
            run_capture(context, extension_id, fixture)
            context.close()
    server.shutdown()


if __name__ == "__main__":
    main()
