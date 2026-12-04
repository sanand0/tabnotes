# tabnotes

## Tab sleeping, 04 Dec 2026

<!--
cd ~/code/tabnotes
claude --model opus --effort medium
-->

Add a column that lets me put tabs to sleep. It should show the tab's sleep status as 🟢 (tooltip: Awake) or 🔴 (tooltip: Asleep). Clicking on it should toggle the state.

Also, improve the look and feel and usability. For example:

- Merge the .query-bar and the .action-bar.
- I don't need a "Clear filters" button.
- "Settings" can be an icon.
- Move "Delete records" out of the actions dropdown and promote it to a separate button - I use it often.

... and generally improve the look and feel, fixing obvious issues.

---

Use ⭕ for asleep

<!-- claude --resume e57ce80f-c158-4561-a4fd-5a3a2496b720 -->

## Restart, 28 Jul 2026

<!--
cd ~/code/tabnotes/
dev.sh -- codex --yolo --model gpt-5.6-sol --config model_reasoning_effort=medium
-->

On Edge restart, I have what you see in tabnotes-backup-2026-07-28-07-05-SGT.json. Several unmatched tabs are STILL present.

Fix the issue. Note that you tried this twice already, but it's still happening. Check out the last 2 sessions (e.g. via logs in ~/.codex/):

019fa0d0-bae4-7801-b947-2e91ebe05ba0
019f75e5-0481-74c1-a5ac-2d03c2f51c99

How come the unmatched tabs are still present? Note that they're showing as closed right now.
Feel free to use CDP if it'll help in any way.

Think about this - and other kinds of restart issues and see how you can handle this.
Ask me if you need me to take a call.
Make sure that "Recover restored tabs" handles this well - in simple, robust, and reliable ways.

---

Update to v0.1.3 and commit. No need to push - I'll do that.

<!-- codex resume 019fa5d8-9572-7101-86fd-d5d579aa5fe6 --yolo -->

## Crash recovery, 27 Jul 2026

<!--
cd ~/code/tabnotes/
dev.sh -- codex --yolo --model gpt-5.6-sol --config model_reasoning_effort=medium
-->

Edge crashed again. On restart, I have what you see in aartifacts/tabnotes-backup-2026-07-27-07-40-00-SGT.json. Several unmatched tabs are STILL present.

Fix the issue.

Also, I'm no longer using the extension purely in the side panel. I mostly use it as a separate tab, `extension://dopejnliofiijpahnjgmmngjmaiehikf/sidepanel.html`. Add an option to the extension to allow opening it in a separate tab and make that the default. The side panel should still be available, but not the default.

Thirdly, when a window (or sometimes even a tab group) closes, the window is unmatched, not closed. Is that because window close events are not being handled? Can we fix that?

---

Publish a new release, 0.1.2. Commit, push, and check.

<!-- codex resume 019fa0d0-bae4-7801-b947-2e91ebe05ba0 --yolo -->

## Prepare for OpenAI Build Week, 21 Jul 2026

<!--
cd ~/code/tabnotes/
dev.sh -- codex --yolo --model gpt-5.6-sol --config model_reasoning_effort=medium
-->

<!-- Source: https://chatgpt.com/c/6a5ef1ab-0888-83e8-a9f6-3a180ea029eb -->

````markdown
Prepare this repository for the OpenAI Build Week submission. Work autonomously, make sensible decisions, and complete everything possible in this session.

## Objective

Produce a polished, judge-ready Tabnotes repository and publish a verified `v0.1.1` release.

The submission story is:

> Browsers remember URLs. Tabnotes remembers why they mattered.

The most important product differentiators are:

1. Durable browser working memory, not merely tab organization.
2. Context survives closing and reopening tabs.
3. Crash recovery is conservative: Tabnotes visibly refuses to guess when identity is ambiguous.
4. All data remains local. Tabnotes reads no page contents, uses no server, and requires no account.
5. The project was built and verified through a substantial GPT-5.6 Codex workflow.

## Non-negotiable safeguards

- Treat the current uncommitted `README.md` and `LICENSE` as user-authored work. Preserve and improve them; never discard or overwrite them wholesale.
- Do not use, inspect, capture, export, or screenshot the current everyday browser profile or its existing Tabnotes data. It contains private information.
- Use a completely isolated temporary Chrome or Edge profile and only synthetic local pages and records for all submission assets.
- Do not include real names, email addresses, employers, clients, financial information, messages, URLs, account identifiers, or third-party confidential content.
- Do not invent or redraw the Tabnotes interface. Gallery images must use screenshots of the actual functioning extension.
- Do not add submission tooling or dependencies to the packaged browser extension.
- Do not change production behavior unless a deterministic test reveals a genuine defect that must be fixed.
- Do not force-push, rewrite history, amend existing commits, delete releases, or publish anything other than `v0.1.1`.
- Make local commits as useful, but push only after all checks pass.
- Keep generated browser profiles, caches, raw recordings, and dependencies out of Git.
- Use plain ASCII punctuation in documentation where practical.
- If any browser-automation step is genuinely blocked, do not fabricate an output. Complete everything else and document the exact remaining manual command or action.

## 1. Inspect and plan

First:

1. Read the current `README.md`, `LICENSE`, `PLAN.md`, `prompts.md`, `.gitignore`, `manifest.json`, `package.json`, `package-lock.json`, and `.github/workflows/release.yml`.
2. Check `git status`, the remote state, existing tags/releases, and whether `origin/main` has advanced.
3. Preserve current local changes.
4. Add a concise section for this work to `PLAN.md` or the existing planning mechanism, then execute it.
5. Confirm that no secrets or credentials are present in commands or generated files.

If the remote has unexpectedly diverged, inspect carefully and integrate only through a safe fast-forward or normal rebase. Never force-push.

## 2. Improve the README without disrupting end-user flow

Keep the README primarily for end users.

Near the top, directly below `# Tabnotes`, add only these useful badges:

```markdown
[![Latest release](https://img.shields.io/github/v/release/sanand0/tabnotes?display_name=tag&sort=semver)](https://github.com/sanand0/tabnotes/releases/latest)
[![Tests](https://github.com/sanand0/tabnotes/actions/workflows/release.yml/badge.svg)](https://github.com/sanand0/tabnotes/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
```

Verify that every badge URL works.

Add a prominent but restrained link near the introductory privacy paragraph:

```markdown
[Download the latest release](https://github.com/sanand0/tabnotes/releases/latest)
```

The Install section already links to the latest release; retain that too.

Preserve the existing wording of the Build Week/Codex section unless correcting factual, ordering, grammar, or link problems. Move `## Built with Codex and GPT-5.6` before `## For contributors` if this improves the end-user flow.

After generating the assets, add one clean real-product hero image near the introduction, only if it is legible and genuinely improves the README:

```markdown
![Tabnotes turns browser tabs into durable, searchable working memory](./submission-assets/final/hero.png)
```

Do not fill the README with submission-specific marketing. Keep the detailed gallery, storyboard, and asset instructions under `submission-assets/`.

Ensure the licence is standard MIT text and likely to be recognized by GitHub. Preserve the current copyright holder unless there is a clear formatting issue.

## 3. Create a high-quality `submission-assets/` package

Create a reproducible structure similar to:

```text
submission-assets/
  README.md
  demo/
    pages/
    demo-backup.json
  scripts/
  source/
  final/
    hero.png
    thumbnail.png
    gallery-01-working-memory.png
    gallery-02-context-search.png
    gallery-03-close-keep-reopen.png
    gallery-04-recover-without-guessing.png
    gallery-05-actions-and-fields.png
    gallery-06-private-portable.png
    gallery-07-built-with-codex.png       # optional, only if strong
  video/
    storyboard.md
    narration.md
    recording-checklist.md
```

Adapt the structure when technically useful, but keep final deliverables easy to find.

### Synthetic demonstration data

Create synthetic local HTML pages and an importable Tabnotes backup designed specifically for judging.

Use approximately 20-30 records across believable but entirely fictional personal workflows such as:

- Research
- Workshop preparation
- Weekend travel
- Home projects
- Reading
- Follow-ups
- Product comparisons
- Ideas

Example titles:

- Research resilient browser sessions
- Compare lightweight local databases
- Weekend cycling route
- Workshop examples to revisit
- Home repair checklist
- Article to discuss next week
- Follow up next Thursday
- Notes on local-first software
- Browser recovery edge cases
- Reading queue: interface design

Example tags:

- Research
- Follow-up
- Ideas
- Travel
- Home
- Reading
- Workshop

Include useful notes and custom fields so the value is visible when searching. Include active, closed, retained, and unmatched records. Include opener relationships only between synthetic pages.

Generate or validate `demo-backup.json` using the actual production import/schema logic. Add an automated validation test or script proving the fixture is accepted. Do not manually approximate an undocumented format.

Use synthetic local pages with simple original favicons and no third-party logos or trademarks. Prefer `*.localhost` or another clearly local setup.

### Isolated browser capture

Launch a separate temporary Chrome or Edge profile, preferably under `/tmp`, on a different debugging port. Load the unpacked extension from this repository.

Never connect asset automation to the currently running everyday browser profile.

Exercise the actual extension:

- Open the synthetic local pages.
- Import or otherwise populate the validated synthetic fixture.
- Demonstrate search by contextual notes/tags.
- Show editing Notes and Tags.
- Show active, closed, retained, and unmatched states.
- Show closing and reopening a retained record.
- Show Settings and `Recover restored tabs`.
- Show bulk actions and custom fields.
- Show JSON/TSV export controls.

Where practical, capture actual before-and-after states. Use real extension screenshots and combine them into explanatory artboards; do not create fake UI.

### Visual design requirements

Every final Devpost image must:

- Be exactly 1500 x 1000 pixels, a 3:2 ratio.
- Be PNG.
- Be below 5 MB.
- Remain understandable when displayed around 300 pixels wide.
- Use short, high-contrast annotations.
- Use consistent typography and restrained visual treatment.
- Emphasize the product UI rather than decorative artwork.
- Contain no PII, confidential information, or browser-profile residue.
- Have metadata stripped where practical.
- Avoid copyrighted music, art, screenshots, logos, or other assets.

Use actual Tabnotes typography and colours where appropriate. A simple light-theme capture is likely most legible.

### Required images

#### `hero.png`

A clean, mostly unannotated screenshot of the actual extension populated with synthetic data. It should work inside the README.

#### `thumbnail.png`

Composition:

- Actual browser/Tabnotes product screenshot is dominant.
- Headline: `Your browser forgets.`
- Second line: `Tabnotes doesn't.`
- Small supporting line: `Search · Annotate · Recover`
- Show at least one closed record and one unmatched record.
- No generic AI artwork.

#### Gallery 1: Browser working memory

Message:

> Browser working memory

Show a polished full extension view with synthetic records representing several kinds of work.

#### Gallery 2: Context search

Message:

> Find the thought, not just the URL

Show a search term found through a note, tag, or custom field rather than merely the page title.

#### Gallery 3: Retention

Message:

> Close the tab. Keep the context.

Use a clear two-state composition showing a retained closed record and the same durable record reopened with notes intact.

#### Gallery 4: Recovery

Message:

> Recover without guessing

Show restored/recovered records alongside a deliberately unresolved Unmatched record. Make the conservative behaviour understandable.

#### Gallery 5: Actions and fields

Message:

> Make every tab actionable

Show notes, tags, custom fields, selection, and useful bulk actions without overcrowding the frame.

#### Gallery 6: Privacy and portability

Message:

> Local, private, portable

Show JSON/TSV controls and a concise annotation:

`No page contents · No server · No account`

#### Optional Gallery 7: Codex evidence

Create this only if it is visually strong.

Message:

> Built through evidence, not vibes

Use repository-only evidence such as:

- `PLAN.md`
- the initial and crash-recovery commits
- the primary Codex session identifier
- the 127 passing tests
- the 5,000-record performance improvement

Do not expose private logs, home-directory paths, system details, tokens, or unrelated terminal history.

### Reproducible tooling

Create scripts that can regenerate the demo fixture and final images.

Prefer the smallest reliable stack. Keep any asset-only package or dependencies nested under `submission-assets/`, or use self-contained `uv` scripts. Do not modify the extension's runtime dependency model.

The scripts should:

1. Start any local synthetic-page server.
2. Launch or connect to the isolated browser profile.
3. Load the unpacked extension.
4. Seed the validated synthetic data.
5. Capture real UI screenshots.
6. Compose the final 3:2 artboards.
7. Verify dimensions and file sizes.
8. Strip unnecessary metadata.
9. Run a PII/confidentiality audit over source text and generated fixture files.

Add `submission-assets/README.md` documenting:

- What each final image is for.
- How it was generated.
- Exact regeneration commands.
- Which parts use actual product screenshots.
- The synthetic-data policy.
- The PII audit performed.
- Any manual step still required.
- Recommended Devpost upload order.

Use the available image-viewing capability to inspect every final image. Iterate on obvious clipping, tiny text, weak hierarchy, unreadable screenshots, or misleading annotations.

### PII and confidentiality audit

Before committing, audit `submission-assets/` for:

- Email-address patterns.
- Phone-number-like patterns.
- Real personal names.
- `Anand`, `Straive`, client names, bank names, private email subjects, and known account identifiers.
- Absolute home-directory paths.
- Tokens, secrets, cookies, extension storage, or browser profile files.
- URLs other than synthetic local URLs and public Tabnotes/OpenAI/GitHub links deliberately used in documentation.

The licence and public repository attribution are exempt from the synthetic-asset name restriction. The visual assets and demo fixture are not.

Record the audit result in `submission-assets/README.md`.

## 4. Prepare the video package

Create judge-focused documents under `submission-assets/video/`.

### `storyboard.md`

Design a 2:30-2:45 public demo with this sequence:

1. Many synthetic tabs as unfinished thoughts.
2. Open Tabnotes and reveal the durable table.
3. Search by context in a note/tag.
4. Add or edit context.
5. Keep, close, and reopen a record.
6. Demonstrate recovery without guessing.
7. Show local export/privacy.
8. Show Codex evidence, tests, and the real crash-driven iteration.
9. Return to the product and close with the working-memory proposition.

For every shot include:

- Approximate start/end time.
- Exact UI state.
- On-screen action.
- Narration purpose.
- Any setup required.
- Whether it is safe to record from the isolated profile.

### `narration.md`

Write a natural narration under three minutes. It must explicitly cover:

- The problem.
- The functioning product.
- Why conservative Unmatched recovery matters.
- Local-only privacy.
- How GPT-5.6 in Codex converted explicit invariants into tests and implementation.
- The 5,000-record performance improvement.
- The real browser crash that led to the recovery workflow.
- The current 127-test gate.

Avoid generic hackathon language and exaggerated claims.

### `recording-checklist.md`

Include:

- Use only the isolated synthetic profile.
- Hide notifications, account avatars, bookmarks, recent files, and desktop details.
- Record at a readable scale.
- Keep the final public YouTube video below three minutes.
- Check audio intelligibility.
- Verify every URL and title visible in the recording.
- Verify the build shown is exactly `v0.1.1`.
- Recommended YouTube title and description.
- Suggested Devpost upload order.

Do not attempt to publish the video unless a complete reliable recording and authenticated YouTube workflow are already available. Preparing the reproducible state and script is sufficient.

## 5. Publish `v0.1.1`

After the documentation and asset work is complete:

1. Confirm the repository tests pass before changing versions.
2. Bump the version consistently from `0.1.0` to `0.1.1` in:
   - `manifest.json`
   - `package.json`
   - `package-lock.json`, including all relevant root package entries
3. Prefer a standard command such as `npm version 0.1.1 --no-git-tag-version` for package files, followed by the manifest update.
4. Verify all version occurrences intended to represent the release are consistent.
5. Update examples in release documentation only where they incorrectly imply that `v0.1.0` is current. Do not rewrite historical evidence.
6. Run:
   - `npm ci`
   - `npm test`
   - `npm run check`
   - `git diff --check`
   - any new submission-asset validation and PII-audit commands
7. Confirm all 127 existing tests still pass, plus any new asset-only validation tests.
8. Review every staged file. Ensure no profile, cache, secret, PII, raw browser data, or dependency directory is staged.
9. Create clear commits. A sensible structure is:
   - README/licence and Build Week submission documentation
   - Reproducible submission assets
   - Release `v0.1.1`

   Adjust only when another grouping is cleaner.

10. Push `main` once, after every local commit and verification has succeeded.

The existing workflow should package and publish `v0.1.1` automatically. Do not create a duplicate release manually unless the workflow is conclusively unable to do so and the same verified archive can be published safely.

## 6. Verify the published release

After pushing:

1. Watch the GitHub Actions run for `.github/workflows/release.yml`.
2. If it fails, diagnose and fix the root cause, rerun all local gates, commit, and push.
3. Verify that GitHub contains release tag `v0.1.1`.
4. Verify that it is the latest release and targets the expected final commit.
5. Download the public release ZIP into `/tmp`.
6. Run `unzip -t`.
7. Extract it and verify:
   - `manifest.json` is at the archive root.
   - Its version is `0.1.1`.
   - All required extension files are present.
   - No source-only submission assets, tests, private data, or development dependencies are in the extension ZIP.
8. When feasible, install the exact downloaded ZIP contents into another clean temporary browser profile and perform this judge flow:
   - Open synthetic pages.
   - Open Tabnotes.
   - Search.
   - Edit a note or tag.
   - Retain and close a record.
   - Reopen it.
   - Export JSON or TSV.
9. Confirm the README badges resolve and the latest-release link points to `v0.1.1`.

If GitHub or browser authentication blocks a final remote step, leave the repository locally complete and report the exact command or click required. Do not claim that anything was published unless verified.

## 7. Final response

Return a concise completion report containing:

- Commits created.
- Files added or materially changed.
- Final image filenames and dimensions.
- Synthetic-data and PII-audit result.
- Test/check counts.
- Release workflow URL and result.
- Public `v0.1.1` release URL.
- Downloaded-release verification result.
- Whether the exact ZIP was install-tested.
- Any genuinely remaining manual tasks, especially video recording/upload.
- The recommended Devpost thumbnail and gallery upload order.

Do the work now. Do not stop after proposing a plan.
````

---

```markdown
Make one final submission-preparation commit. Do not change extension behavior, bump the version, create another release, or modify the existing v0.1.1 release.

## 1. Correct README.md

Replace the inaccurate sentence saying that the project entered Build Week with 127 tests.

Use:

> Before the submission-asset pass, the project had 127 tests. The isolated browser capture exposed a close-versus-refresh race. `v0.1.1` adds a regression test, so the current gate contains 128 tests across eight suites, followed by syntax, type, and formatting checks.

Preserve the rest of the README unless a factual correction is necessary.

## 2. Make video setup actually usable

The current `submission-assets/scripts/capture.py` is headless, uses a temporary profile, and deletes the profile when it exits. The recording checklist therefore cannot literally use the profile it creates.

Add the smallest reliable headed video-preparation workflow. Prefer a new script such as:

`submission-assets/scripts/prepare-video.py`

It should:

- Use the exact published `v0.1.1` extension ZIP, not the repository working tree.
- Accept a local release ZIP path, or download `v0.1.1` from GitHub when no path is supplied.
- Verify that the extracted `manifest.json` says `0.1.1`.
- Use an isolated profile under `/tmp`, never the everyday browser profile.
- Start the synthetic local-page server on port 4173.
- Launch a visible Chrome or Chromium window with only the extracted release extension loaded.
- Open the synthetic pages needed for the storyboard.
- Seed the validated synthetic fixture through the same production import path used by `capture.py`.
- Open Tabnotes in a usable visible state.
- Keep the browser and local server alive until I press Enter or Ctrl-C.
- Print the profile path, extension path, synthetic URLs, and short recording instructions.
- Support a clean reset so I can rehearse more than once.
- Clean up safely on request, but do not delete the profile before recording is finished.
- Never use or expose private browser data.

Refactor shared helpers out of `capture.py` only if that makes the implementation simpler and safer. Do not over-engineer it.

Test the headed preparation workflow as far as the environment permits. Confirm that the visible browser contains only synthetic data and that the extension loaded is exactly v0.1.1.

## 3. Update the video documentation

Correct `submission-assets/video/recording-checklist.md` and `submission-assets/README.md` so they use the new preparation command.

Make the exact sequence easy to follow:

1. Prepare the isolated v0.1.1 demo environment.
2. Rehearse the storyboard.
3. Record.
4. Stop and clean up.

Do not claim that `capture.py` leaves behind a recordable profile.

## 4. Verify and commit

Run:

- `npm test`
- `npm run check`
- `git diff --check`
- `node submission-assets/scripts/validate-demo.mjs`
- the PII audit
- any validation for the new preparation script

Review the staged files for PII, browser data, caches, extracted release files, and temporary profiles.

Commit with a message such as:

`Prepare isolated video demo`

Push `main`.

Do not alter, recreate, or supersede the existing v0.1.1 release.

Finish by reporting the exact command I should run to prepare the recording environment and any remaining manual steps.
```

<!-- codex resume 019f8338-17f6-7e00-b717-5af50a84d770 --yolo -->

## Reconcile on start again, 18 Jul 2026

<!--
cd ~/code/tabnotes/
dev.sh -- codex --yolo --model gpt-5.6-sol --config model_reasoning_effort=medium
-->

Edge crashed. On restart, I have what you see in artifacts/tabnotes-backup-2026-07-18-23-30-SGT.json. Several unmatched tabs are CLEARLY present.

Is there a problem in the algorithm? Or is there a possibility that the extension is not refreshed? (Unlikely, I think, because I reloaded the extension page `extension://dopejnliofiijpahnjgmmngjmaiehikf/sidepanel.html` a couple of times.)

--- <!-- steering -->

FYI: After a crash, when Edge reopens, it asks me if I want to restore the tabs. I then restore it a few seconds (sometimes a few minutes or longer) later.

---

Create a MINIMAL fix that robustly reconciles the tabs. If you think a button that I can apply after a crash-restart is the best way, that's fine. Any other robust approach works well, too.

<!-- codex resume 019f75e5-0481-74c1-a5ac-2d03c2f51c99 --yolo -->

## Add README, 18 Jul 2026

<!--
cd ~/code/tabnotes/
dev.sh -- codex --yolo --model gpt-5.6-sol --config model_reasoning_effort=medium
-->

This repo is deployed at https://github.com/sanand0/tabnotes. If creating a release would help users, do so (using `gh`) and automate the release process using a GitHub Actions workflow. Run and test the workflow.

Once done, add a README.md (intended mainly for end users) explaining this extension in simple terms, covering how to install it _and_ how to use it in practice. Keep it concise and informative.

Do these on a separate branch, not main, and commit as you go. Keep a PR ready for me on GitHub that I will review and merge.

Keep code, config, etc. minimal and elegant.

<!-- codex resume 019f7313-fe33-7463-9b23-dbaf64e264ae --yolo -->

## Reconcile on start, 18 Jul 2026

<!--
cd ~/code/tabnotes/
dev.sh -- codex --yolo --model gpt-5.6-sol --config model_reasoning_effort=medium
-->

When I restarted my system, tabnotes listed a series of tabs as unmatched. But these same tabs are still open (active) in the browser.

See the dump at artifacts/tabnotes-backup-2026-07-18-09-55-SGT.json

Why might this be happening?
If there is a clean way to eliminate this problem (ideally by reducing, rathar than increasing, the number of lines of code), do that.
If the problem may recur, ask me if adding a button to manually trigger a reconciliation would be useful - but only if it is a clean solution.

<!-- codex resume 019f72f2-9255-7500-b309-4a65e857c42f --yolo -->

## Revisions, 17 Jul 2026

<!--
cd ~/code/tabnotes/
dev.sh -- codex --yolo --model gpt-5.6-sol --config model_reasoning_effort=medium
-->

- On the table, inside the title column (and in the filters bar) use Unicode icons instead of the badges. Active does not need a badge. Use 🟡 instead of unmatched, 🔴 instead of closed. On the filters bar, use the label as well as the unicode icon.
- Count tabs as "Viewed" only if no new tab has been viewed for 5 seconds. Effectively, apply throttling. Otherwise, don't update lastViewedAt. This prevents counting tab-scrolling as viewing.
- Merge what's in `<main>` into `<header>` responsively, saving space at the top.

<!-- codex resume 019f6f0f-ad75-7f80-968a-1247808b69e6 --yolo -->

## Initial version, 13 Jul 2026

<!--
cd ~/code/tabnotes/
dev.sh -- codex --yolo --model gpt-5.6-sol --config model_reasoning_effort=medium
-->

<!-- https://chatgpt.com/c/6a545187-1e10-83ee-b084-871c4cf69da3 -->

```markdown
Create a self-contained Chrome/Edge Manifest V3 extension that acts as a durable, searchable tab manager and continuously exports active tabs to a user-selected TSV file.

First read and follow these skills:

- `code`
- `design`
- `devtools`
- `vitest-dom`
- `plan`

Create and maintain `PLAN.md` while working.

Use plain modern JavaScript with ESM and `// @ts-check`, not TypeScript. Prefer native browser APIs, minimal files, no framework, no content scripts, no backend, no remote assets, and no unnecessary build step or dependencies.

## Product model

Use one unified table containing durable tab records with these statuses:

- `active`: currently attached to a browser tab
- `closed`: observed being closed
- `unmatched`: previously active but not confidently found after restart or crash recovery

Each record has:

- a permanent extension-generated record ID
- current session `tab.id`, when active
- first-opened timestamp
- last-active timestamp where available
- closed timestamp where applicable
- last-known window, index, group, title, URL, pinned, muted, audible and discarded state
- user-defined field values
- created and updated timestamps

The durable record represents a logical tab. It follows the tab through navigation, title changes, grouping, pinning, and movement between windows.

Use a versioned, migration-friendly schema in `chrome.storage.local` or IndexedDB. Never depend on service-worker memory for durable state.

## First-opened time

Record `openedAt` when `chrome.tabs.onCreated` is observed.

For tabs that already exist when the extension is installed, use the first time the extension observes them and mark the timestamp internally as approximate. Show a tooltip such as “First seen by Tabnotes” when it is approximate.

Preserve `openedAt` across browser restarts and when a closed record is reopened. Also record `lastReopenedAt` where useful.

## Persistence and recovery

Save user edits immediately. Closing the browser, service-worker suspension, a browser crash, accidental tab closure, or restarting the machine must not lose user-entered data.

Within a session, associate records exactly using `tab.id`.

Continuously persist enough ordered snapshot information to reconcile records after restart: URL, title, window and tab order, group, pinned state, opener where available, and neighbouring tabs.

On startup:

1. Query all current tabs.
2. Match them against previously active records.
3. Automatically reattach only high-confidence matches.
4. Never match a new tab to an archived record solely because its URL is equal.
5. Preserve ambiguous records as `unmatched`, rather than attaching them incorrectly or deleting them.
6. Create new records for genuinely new tabs.

When a tab closes:

- If it has any user-entered field value, or has been explicitly marked to keep, retain it forever as `closed`.
- Preserve all last-known metadata.
- If it has never contained user data and is not marked to keep, it may be removed to avoid accumulating a complete browsing history.
- Once a record has been retained as closed or unmatched, never delete it automatically, even if its fields are later cleared.

Permanent deletion must always be an explicit confirmed action.

## Custom fields

Implement a generic custom-field system so adding metadata columns requires no code changes.

Provide these default fields:

- `Notes`: long text
- `Tags`: multiple tags

In Settings, allow users to add, rename, configure, hide, and explicitly delete custom fields. Support only these useful types:

- text
- long text
- tags
- number
- date
- checkbox
- select

Each field has a stable internal ID independent of its display name. Renaming a field must not affect stored data.

A newly added field immediately becomes available as an editable, sortable, filterable column. Use type-aware editors, filters, sorting, TSV serialization, and JSON export.

Deleting a field and all its values is destructive and requires confirmation. Include field definitions in lossless exports.

## Main table

Use one table rather than separate Active, Closed, and Unmatched screens.

Useful fixed system columns include:

- status
- title
- URL
- group
- opened
- last active
- closed
- window
- index
- pinned
- muted
- discarded
- has data

Then append custom fields such as Notes and Tags.

Optimize the default layout for:

1. title
2. notes
3. tags
4. group
5. opened

Hide low-value metadata columns by default.

Requirements:

- Title and Notes are the widest columns.
- Column boundaries are draggable and resizable.
- Columns are individually hideable and showable.
- Widths, visibility, and order are persisted.
- The header remains visible while scrolling.
- Clicking a header toggles ascending, descending, and unsorted.
- Sorting is type-aware.
- Preserve the focused input, cursor, selection, and unsaved keystrokes during browser-event refreshes.
- Avoid replacing the entire table DOM while a field is being edited.
- Work well at narrow and wide side-panel sizes.
- Support light and dark browser themes.
- Use a dense, functional interface suitable for hundreds of tabs.
- Show favicons and group colours where available without making them separate required columns.

Do not introduce a large data-grid dependency. Benchmark with at least 5,000 durable records. Add simple windowed rendering only if measured DOM performance requires it.

## Opening and focusing tabs

Make the title cell behave as the primary action.

For an active record:

- Clicking or pressing Enter on the title focuses its browser window and activates the tab.
- Use both window focus and tab activation.
- Do not reload the page.

For a closed or unmatched record:

- Clicking the title opens its last-known URL in a new tab.
- Explicitly associate the newly created tab with the same durable record.
- Change its status to active.
- Preserve its original `openedAt`.
- Record the reopening time.
- If the record is already active elsewhere, focus that tab instead of opening a duplicate.

Ctrl/Cmd-click may open the URL as a genuinely new, unassociated tab.

## Search, filters, and sorting

Provide:

- one global search box covering title, URL, group, Notes, Tags, and textual custom fields
- quick status filters: All, Active, Closed, Unmatched
- a clear-all-filters action
- result and selected-row counts
- persisted filters and sort order

Each column header should offer a compact type-aware filter popover.

Support at least:

- text: contains, does not contain, is empty, is not empty
- tags: contains any, contains all, excludes, is empty, is not empty
- number/date: equals, before/below, after/above, range, empty
- boolean: yes, no, either
- select/status/group: one or more selected values

Combine different column filters with AND.

This must make workflows such as these straightforward:

- show active tabs in one group with empty Notes, sorted by oldest Opened
- show all closed records containing any user data
- show tabs tagged `read-later`
- show unmatched records with Notes
- find old inactive tabs, select them, and close or discard them
- reopen a filtered collection of archived tabs

## Selection and bulk actions

Add a leading selection checkbox and support Shift-click ranges.

Bulk actions should operate on the filtered selection rather than requiring actions one row at a time.

Provide only useful, safe actions supported directly by browser APIs.

For active tabs:

- focus
- close
- reload
- duplicate
- pin or unpin
- mute or unmute
- discard from memory
- move to an existing window
- move to a new window
- add to an existing group
- create a new group
- ungroup
- copy URLs

For closed or unmatched records:

- reopen
- attach to an existing active tab
- copy URLs
- mark to keep
- export
- delete durable records

Confirm destructive or large bulk operations, especially closing, reopening, or deleting many rows.

When duplicating an active tab, create a new durable record with a new `openedAt` and empty custom fields. Do not make two browser tabs share one record.

When attaching an archived record to an active tab:

- Replace the active tab’s empty temporary record.
- Refuse to silently overwrite an active record that already has user data.
- Present a clear conflict choice or cancel.

## Row context menu

Right-clicking a row should open a compact custom context menu containing the applicable actions above.

Also provide a visible More button so the same menu works with touch and keyboard. Support Shift+F10 and the keyboard context-menu key.

The context menu should operate on all selected rows when the clicked row is selected; otherwise it should operate only on the clicked row.

Do not attempt full parity with every browser-native tab-menu feature. Omit non-trivial features such as sending to other devices. I can use the real browser tab menu for unsupported operations.

## Browser-event synchronization

Listen to relevant `chrome.tabs`, `chrome.tabGroups`, and `chrome.windows` events.

Use events as dirty signals, then debounce and rebuild the authoritative active-tab snapshot from browser APIs. Do not maintain browser ordering through fragile incremental event logic.

Handle at least:

- created
- updated
- activated
- moved
- attached and detached
- removed
- replaced
- group creation, update, move and removal
- window creation, focus and removal

Persist important association changes before updating presentation or export.

## Live TSV

Maintain a one-way live TSV representing active tabs only.

Provide:

- Choose TSV file
- Write now
- selected file name
- permission status
- last successful write time
- visible errors

Use `showSaveFilePicker()` from a user gesture and persist the `FileSystemFileHandle` in IndexedDB.

The TSV should contain fixed browser/system fields followed by all custom fields in configured order. Adding a custom field changes the TSV header automatically.

Use stable machine-friendly column names, for example:

`window	index	group	title	url	pinned	opened_at	last_active_at	notes	tags	...`

Rewrite the complete file only when generated content changes. Serialize writes so an old write can never overwrite a newer state.

Escape backslash, tab, carriage return, and newline as:

- `\\`
- `\t`
- `\r`
- `\n`

Do not import external edits from the live TSV.

Prefer writing from the Manifest V3 service worker so synchronization continues while the side panel is closed. Verify whether persisted handles and write permission work reliably there in current Chrome and Edge. Use the simplest verified fallback if they do not. Do not add native messaging.

## Export and import

Live TSV is not the durable database.

Provide explicit exports that work even when no live file is selected:

1. Lossless JSON containing:
   - schema version
   - field definitions
   - every active, closed, and unmatched durable record
   - timestamps
   - associations and last-known metadata
   - relevant settings

2. Human-readable TSV containing all durable records, including status and every custom field.

The JSON export must restore the complete database after reinstalling the extension.

Import must:

- validate before modifying storage
- be restart-safe
- merge by permanent record and field IDs
- never silently overwrite conflicting values
- show a concise conflict summary
- preserve unknown future-compatible data where practical

## Simplicity constraints

Prefer one durable record model, one generic field model, and one table renderer.

Avoid:

- React or another framework
- content scripts
- a backend
- native messaging
- external databases
- a separate implementation for every custom field
- a separate page for each record status
- speculative abstractions
- complete emulation of the browser’s native tab menu

Implement the smallest system that supports the stated workflows reliably.

## Tests

Write fast tests first for:

- durable record creation
- exact in-session association by `tab.id`
- opened-time creation and persistence
- approximate opened times for pre-existing tabs
- navigation and title changes without changing record identity
- restart and crash reconciliation
- high-confidence, ambiguous, and rejected matches
- accidental closure with durable data
- removal of empty, never-used closed records
- explicit deletion only
- reopening and reattaching a closed record
- duplicate tabs receiving new records
- custom field creation, rename and deletion
- every field type’s editing, filtering and sorting
- empty and non-empty filters
- combined filters
- table sorting and persisted column settings
- title-click focus and reopen behaviour
- context-menu and bulk-action dispatch
- preservation of active editing during refresh
- TSV escaping and dynamic headers
- serialized and deduplicated file writes
- complete JSON export/import and conflicts
- schema migrations
- performance with 5,000 records

Use Vitest and jsdom where useful. Test observable outputs and behaviour, not implementation details.

## Browser verification

Use CDP at `localhost:9222`.

Try loading the unpacked extension automatically through available Chromium/CDP support. If browser restrictions prevent this, give me the exact directory to load through `edge://extensions` or `chrome://extensions`, then continue after I load it.

Verify through DOM inspection, screenshots, console output, storage inspection, and generated files:

1. title click focuses an active tab
2. title click reopens and reattaches a closed record
3. Notes and Tags persist across restart without export
4. a custom field can be added without changing code
5. custom fields sort and filter correctly
6. oldest active tab without Notes can be found
7. tabs can be filtered, selected, and bulk-managed
8. context-menu actions work
9. group, pin, mute, move, reload, duplicate, discard and close actions work
10. noted tabs remain archived after closure
11. empty closed tabs do not accumulate unnecessarily
12. crash/restart mismatches remain preserved as unmatched
13. column resizing, hiding, sorting and filtering persist
14. editing is not disrupted by background browser events
15. live TSV follows active tabs and custom fields
16. JSON export and import restore the database
17. the table remains responsive with hundreds of active and thousands of archived records

Run formatting, lint, unit tests, DOM tests, accessibility checks, and CDP checks.

## Documentation

Add a concise `README.md` covering:

- Chrome and Edge installation
- permissions and their purpose
- active, closed and unmatched records
- persistence and crash recovery
- meaning and limitations of Opened time
- custom fields
- searching, filtering and bulk actions
- live TSV
- export and import
- architecture and schema
- tests
- verified limitations

Do not merely describe the solution. Build it, run all validations, fix defects, and finish with exact validation results and remaining risks or unknowns. Never claim something was verified without evidence.
```

--- <!-- steering -->

```markdown
The WIP already has durable record IDs, `openedAt`, restart reconciliation, and export/import. Two corrections are needed: `lastActiveAt` currently advances on refresh for every window’s active tab, and opener data is only temporary matching metadata.

Modify the existing `~/code/tabnotes/` implementation in place. Do not redesign or duplicate existing architecture.

Add durable access, provenance, and restored-tab continuity.

## Access times

Fix `lastActiveAt`: it must represent when the tab last became active, not when Tabnotes refreshed it.

- Persist the maximum of the existing value and `tab.lastAccessed`, converted to ISO time.
- Do not update it merely because `tab.active` is true during a snapshot.

Add `lastViewedAt`, meaning the last time the tab was active in the browser’s focused window. Update it when:

- a tab is activated in the focused window
- a window gains focus, using its active tab
- Tabnotes focuses a tab

Add sortable/filterable columns:

- `Last viewed`, visible by default
- `Last active`, hidden by default

Preserve both values after closing, restarting, exporting, and importing.

## Opened-from provenance

Add the `webNavigation` permission and persist immutable fields:

- `openedFromRecordId`
- `openedFromUrl`
- `openedFromTitle`
- `openedFromAt`
- `openedFromMethod`: `navigation-target`, `opener-tab`, `duplicate`, or `unknown`

Use `chrome.webNavigation.onCreatedNavigationTarget` as the primary source and `tab.openerTabId` during `tabs.onCreated` as fallback. Resolve and save the source record, URL, and title immediately because the opener may later close.

Do not change provenance when either tab navigates. Leave it unknown for typed URLs, bookmarks, external applications, and restored sessions where no reliable opener exists.

For Tabnotes’ Duplicate action, create a new durable record whose opener is the source record with method `duplicate`.

Add an `Opened from` sortable/filterable text column showing source title, falling back to source URL. Keep it hidden by default. Include all provenance fields in JSON and TSV exports.

## Undo Close Tab continuity

Chrome cannot preserve its numeric `tab.id`; preserve the existing permanent Tabnotes record ID.

Add the `sessions` permission.

- After a retained tab closes, conservatively associate its durable record with the corresponding entry from `chrome.sessions.getRecentlyClosed()`, storing its temporary `sessionId`.
- When Tabnotes reopens that record, prefer `chrome.sessions.restore(sessionId)` and attach the restored tab to the same durable record.
- For native Undo Close Tab/Ctrl+Shift+T, correlate the restored tab with the recently closed durable record using session changes, timing, URL, title, and structural context.
- Reattach only when the match is unique and high-confidence.
- Never use equal URL alone.
- If ambiguous, leave the durable record closed and keep the restored tab as a separate active record.

Add `lastClosedAt`, `lastReopenedAt`, and `reopenCount`. Preserve the original `openedAt` and custom fields across every restoration.

Prioritize single-tab restoration. Skip whole-window restoration if it requires substantially more machinery; document that limitation.

## Migration and verification

Increment the schema version and migrate existing records without losing data.

Add focused tests for:

- `tab.lastAccessed` semantics
- focused versus unfocused activation
- opener capture and immutability
- opener closing before the destination
- duplicate lineage
- Tabnotes-initiated session restore
- unique native Undo Close correlation
- ambiguous and identical-URL cases remaining unmerged
- export/import and TSV columns
- migration from the current schema

Run existing checks and test the new behaviour in Edge through CDP where possible. Report native Ctrl+Shift+T separately if it requires manual verification.
```

--- <!-- steering -->

I'm not able to reduce the width of the title, group, ... tags below a minimum. I want to be able to make them as small as possible.
Increase the font size by 50%.
Add visual indicators for closed, unmatched, active, ... tabs. I get a little confused when I see duplicate tab entries and maybe it's because of one of these...

--- <!-- steering -->

I'm still not able to make the Title reduce its width. When I drag it beyond a point to the left, it triggers a sort instead.

---

Clean up what's not required and commit relevant files.

<!-- codex resume 019f5a20-e97b-7e20-9900-02c7ffe135c4 --yolo -->
