# Recording checklist

## 1. Prepare the isolated v0.1.1 environment

From the repository root, start a fresh rehearsal from the exact published release:

```bash
uv run --script submission-assets/scripts/prepare-video.py --reset
```

Leave that terminal running. The command verifies the public ZIP digest and manifest version, creates an isolated profile under `/tmp`, starts the local server on port 4173, imports the validated fixture through Tabnotes, and opens the functioning `v0.1.1` extension in visible Chromium. Use only this window; never open the everyday browser profile.

## 2. Rehearse

- Follow `submission-assets/video/storyboard.md` once before recording.
- Hide notifications, account avatars, bookmarks, recent files, downloads, desktop details, and unrelated windows.
- Close developer tools unless the shot explicitly shows clean repository-only evidence.
- Verify every visible title is synthetic and every page uses a `*.localhost` host on port 4173.
- Record at a readable scale; use a 16:9 canvas but keep the side panel wide enough for Notes, Tags, and Next action.
- If you need a clean rehearsal, press Enter to stop, then run the preparation command again with `--reset`.

## 3. Record

- Keep the finished public video below three minutes; the storyboard target is 2:40.
- Follow the storyboard order and avoid unscripted browsing.
- Let each search, close/reopen, and recovery result settle before moving on.
- Record clean room tone and keep narration intelligible above interface sounds.
- Do not open a real file picker, downloads folder, account page, or browser history.

## 4. Stop and clean up

After the recording is safely saved, return to the preparation terminal and press Enter or Ctrl-C. The browser and server stop, but the isolated profile is retained. Remove it only when no more rehearsal or recording is needed:

```bash
uv run --script submission-assets/scripts/prepare-video.py --cleanup
```

## Final review

- Confirm the build shown is exactly `v0.1.1`.
- Verify every visible URL, title, note, tag, filename, and terminal line.
- Confirm the ambiguous workshop pair remains Unmatched and the unique crash-session record reconnects.
- Check audio on headphones and speakers; remove clicks, clipping, and long silences.
- Confirm the public YouTube upload is unlisted or public as required and remains below three minutes.

Recommended YouTube title: `Tabnotes - Durable Browser Working Memory | OpenAI Build Week`

Recommended description:

> Browsers remember URLs. Tabnotes remembers why they mattered. Tabnotes is a local-only Chrome and Edge extension for searchable notes, durable tab context, conservative crash recovery, and portable JSON/TSV export. Built and verified through a substantial GPT-5.6 Codex workflow for OpenAI Build Week. Source and release: https://github.com/sanand0/tabnotes

Recommended Devpost order: `thumbnail.png`, `gallery-01-working-memory.png`, `gallery-02-context-search.png`, `gallery-03-close-keep-reopen.png`, `gallery-04-recover-without-guessing.png`, `gallery-05-actions-and-fields.png`, `gallery-06-private-portable.png`.
