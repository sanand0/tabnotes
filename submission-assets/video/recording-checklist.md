# Recording checklist

## Before recording

- Use only the disposable synthetic profile created by `submission-assets/scripts/capture.py`; never open the everyday browser profile.
- Load exactly the extracted public `v0.1.1` release build and confirm `manifest.json` says `0.1.1`.
- Start the local synthetic-page server and import the validated `demo-backup.json` fixture.
- Hide notifications, account avatars, bookmarks, recent files, downloads, desktop details, and unrelated windows.
- Close developer tools unless the shot explicitly shows clean repository-only evidence.
- Verify every visible title and URL is synthetic and every URL ends in `.localhost:4173`.
- Record at a readable scale; use a 16:9 canvas but keep the side panel wide enough for Notes, Tags, and Next action.

## During recording

- Keep the finished public video below three minutes; the storyboard target is 2:40.
- Follow the storyboard order and avoid unscripted browsing.
- Let each search, close/reopen, and recovery result settle before moving on.
- Record clean room tone and keep narration intelligible above interface sounds.
- Do not open a real file picker, downloads folder, account page, or browser history.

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
