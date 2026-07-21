#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Fail on likely private or non-synthetic content in submission assets."""

from pathlib import Path
import re
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parents[1]
TEXT_SUFFIXES = {".css", ".html", ".js", ".json", ".md", ".mjs", ".py", ".svg", ".txt"}
EMAIL = re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.I)
PHONE = re.compile(
    r"(?<!\w)(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)[ .-]?|\d{3}[ .-])\d{3}[ .-]\d{4}(?!\w)"
)
URL = re.compile(r"https?://[^\s\"'<>`)]+")
HOME_PATH = re.compile(r"/(?:home|Users)/[^/\s]+/")
SECRET = re.compile(
    r"(?:gh[opsu]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]+PRIVATE KEY-----)"
)
BANNED = ["Ana" + "nd", "Stra" + "ive", "client name", "bank name"]


def allowed_url(value: str) -> bool:
    if ".localhost:${port}" in value:
        return True
    parsed = urlparse(value.rstrip(".,;:"))
    host = parsed.hostname or ""
    if host.endswith(".localhost"):
        try:
            return parsed.port == 4173
        except ValueError:
            return False
    if host in {"github.com", "api.github.com", "img.shields.io"}:
        return "tabnotes" in parsed.path.lower() or host == "img.shields.io"
    if host == "www.w3.org" and parsed.path == "/2000/svg":
        return True
    return host == "openai.com" or host.endswith(".openai.com")


problems: list[str] = []
for path in sorted(ROOT.rglob("*")):
    if not path.is_file() or path.suffix.lower() not in TEXT_SUFFIXES:
        continue
    text = path.read_text(errors="replace")
    relative = path.relative_to(ROOT)
    if EMAIL.search(text):
        problems.append(f"email-like text: {relative}")
    if PHONE.search(text):
        problems.append(f"phone-like text: {relative}")
    if HOME_PATH.search(text):
        problems.append(f"absolute home path: {relative}")
    if SECRET.search(text):
        problems.append(f"secret-like value: {relative}")
    if path.name != "audit.py":
        for term in BANNED:
            if re.search(rf"\b{re.escape(term)}\b", text, re.I):
                problems.append(f"restricted name or organization term in {relative}")
    for value in URL.findall(text):
        if not allowed_url(value):
            problems.append(f"non-allowlisted URL in {relative}: {value}")

if problems:
    raise SystemExit("PII/confidentiality audit failed:\n- " + "\n- ".join(problems))
print(
    "PII/confidentiality audit passed: no email, phone, restricted-name, home-path, secret, or non-allowlisted URL matches"
)
