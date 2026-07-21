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

## Prepare the video environment

The screenshot capture profile is intentionally temporary and is not used for recording. Prepare a fresh headed recording environment from the exact published `v0.1.1` ZIP instead:

```bash
uv run --script submission-assets/scripts/prepare-video.py --reset
```

The script downloads the public release when no ZIP path is supplied, pins its published SHA-256, verifies `manifest.json` version `0.1.1`, extracts it under `/tmp/tabnotes-video-v0.1.1`, starts the synthetic server on port 4173, imports the validated fixture through the production message handler, and opens Tabnotes in visible Chromium. If the matching Playwright Chromium build is missing, the script installs it in Playwright's cache. It prints the isolated profile, extracted extension, and synthetic URLs. The browser and server stay open until Enter or Ctrl-C; the profile remains available after they stop.

Use `uv run --script submission-assets/scripts/prepare-video.py /path/to/tabnotes-v0.1.1.zip --reset` to supply a local copy of the exact public ZIP. Use `--reset` before another rehearsal, and clean up only after recording:

```bash
uv run --script submission-assets/scripts/prepare-video.py --cleanup
```

`compose.py` places crops of those real screenshots on consistent 1500 x 1000 artboards. Pillow is used only for asset composition and is never added to the extension package. `verify-assets.py` re-saves final PNGs without optional metadata and checks dimensions, type, filename set, and the 5 MB limit.

## Synthetic-data policy and audit

The fixture contains 24 fictional records across Research, Workshop, Travel, Home, Reading, Follow-up, Comparisons, and Ideas. All demonstration pages are original local HTML with original letter favicons. URLs use only synthetic `*.localhost:4173` hosts. Opener relationships connect synthetic records only. The deliberately ambiguous workshop pair shares recovery identity evidence so the extension's refusal to guess is genuine and reproducible.

The automated audit scans asset text, fixture data, scripts, SVGs, and documentation for email addresses, phone-like strings, restricted names and organizations, absolute home-directory paths, secret/token patterns, and non-allowlisted URLs. The final images were also inspected individually using the image viewer. Audit result for the committed package: passed; no private browser data, PII, confidential content, third-party logos, profile files, caches, dependencies, or raw recordings are included.

## Video package

`video/scenes.yaml` is the source of truth for ten narrated scenes and two silent title cards. Generate the complete video with:

```bash
submission-assets/video/generate-video.sh
```

The command creates only missing Gemini TTS audio and Playwright product recordings, renders repository-evidence scenes, and stitches them with FFmpeg. It uses direct cuts through the continuous product sequence and short dissolves only when the visual context changes. The output is `video/final/tabnotes-build-week.mp4`: 1920 x 1080, 25 fps, about 2:01, with a default English closed-caption track. `video/captions.srt` is the matching sidecar caption file.

Product claims use the exact public `v0.1.1` release with the synthetic fixture. Engineering claims use public prompts, commits, measurements, regression tests, and a fresh 128-test run. Generated audio, raw recordings, intermediate clips, and the final MP4 are ignored by Git. Use `--force` to rebuild all generated files.

`video/video-plan.md` explains the evidence choice for every scene. `video/scene-script.md` records the measured timeline. YouTube upload remains manual.
