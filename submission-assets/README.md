# Tabnotes submission assets

This package tells one product story: browsers remember URLs; Tabnotes remembers why they mattered. Every product image is composed from screenshots of the functioning extension loaded in a disposable browser profile with fictional local data. No interface was redrawn.

## Final files

| File                                            | Use                                                      |
| ----------------------------------------------- | -------------------------------------------------------- |
| `final/hero.png`                                | Clean README product view                                |
| `final/thumbnail.png`                           | Devpost thumbnail and project card                       |
| `final/gallery-01-working-memory.png`           | Durable browser working memory overview                  |
| `final/gallery-02-context-search.png`           | Search matching text found only in a note                |
| `final/gallery-03-close-keep-reopen.png`        | Closed and reopened states with context intact           |
| `final/gallery-04-recover-without-guessing.png` | Unique recovery beside deliberately unresolved ambiguity |
| `final/gallery-05-actions-and-fields.png`       | Notes, tags, custom fields, selection, and bulk actions  |
| `final/gallery-06-private-portable.png`         | JSON/TSV controls and local-only privacy statement       |

Recommended Devpost order: thumbnail, then galleries 01 through 06. The optional Codex-evidence gallery was intentionally omitted; the product screenshots are stronger, while Codex evidence belongs in the short video and repository links.

## Regenerate

From the repository root:

```bash
node submission-assets/scripts/generate-demo.mjs
node submission-assets/scripts/validate-demo.mjs
uv run --script submission-assets/scripts/capture.py
uv run --script submission-assets/scripts/compose.py
uv run --script submission-assets/scripts/verify-assets.py
uv run --script submission-assets/scripts/audit.py
```

`capture.py` starts the synthetic server on port 4173, creates a new temporary browser profile, loads the unpacked extension, discovers its generated extension ID, imports through the production message handler, asserts the 8 active / 12 closed / 4 unmatched fixture distribution, exercises search, editing state, close/reopen, recovery, Settings, fields, selection, and bulk controls, then removes the profile automatically. It defaults to the locally installed Playwright Chromium; set `TABNOTES_CAPTURE_CHROMIUM` to another Chromium executable if needed.

`compose.py` places crops of those real screenshots on consistent 1500 x 1000 artboards. Pillow is used only for asset composition and is never added to the extension package. `verify-assets.py` re-saves final PNGs without optional metadata and checks dimensions, type, filename set, and the 5 MB limit.

## Synthetic-data policy and audit

The fixture contains 24 fictional records across Research, Workshop, Travel, Home, Reading, Follow-up, Comparisons, and Ideas. All demonstration pages are original local HTML with original letter favicons. URLs use only synthetic `*.localhost:4173` hosts. Opener relationships connect synthetic records only. The deliberately ambiguous workshop pair shares recovery identity evidence so the extension's refusal to guess is genuine and reproducible.

The automated audit scans asset text, fixture data, scripts, SVGs, and documentation for email addresses, phone-like strings, restricted names and organizations, absolute home-directory paths, secret/token patterns, and non-allowlisted URLs. The final images were also inspected individually using the image viewer. Audit result for the committed package: passed; no private browser data, PII, confidential content, third-party logos, profile files, caches, dependencies, or raw recordings are included.

## Video package

`video/storyboard.md` defines a 2:40 judge flow, `video/narration.md` supplies the under-three-minute narration, and `video/recording-checklist.md` covers privacy, version, audio, YouTube metadata, and upload order. Recording and YouTube upload remain manual because no authenticated, reviewed recording workflow is available in this repository.
