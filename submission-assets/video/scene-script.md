# Scene-by-scene video script

Voice: `Orus`. Model: `gemini-2.5-flash-preview-tts`.

Times below use generated narration durations and configured silent-card durations.

## 01. Title

Audio: silent - 00:00.0 to 00:01.7 (1.70s)

Transition in: 0.00s

Visual:

Silent dark title card. Show only "Tabnotes" and "Your browser forgets. Tabnotes doesn't."

Narration:

> _(Silence.)_

## 02. Why I built it

Audio: `02-too-many-tabs.mp3` - 00:01.7 to 00:11.8 (10.08s)

Transition in: 0.35s

Visual:

Build up a synthetic collection of research, workshop, travel, home, and reading tabs. Keep titles and short notes readable.

Narration:

> I usually have more than a hundred tabs open. Some are research. Some are reminders. A few have been waiting so long that I have forgotten why they are there.

## 03. The table

Audio: `03-searchable-table.mp3` - 00:11.8 to 00:21.6 (9.85s)

Transition in: 0.22s

Visual:

Open the actual Tabnotes side panel. Pan across Title, Notes, Tags, Next action, and Priority. Continue naturally into the search scene.

Narration:

> Tabnotes puts every tab in a searchable table in the Chrome or Edge side panel. I can add a note, tags, a next action, or my own fields.

## 04. Search the note

Audio: `04-search-context.mp3` - 00:21.6 to 00:29.4 (7.78s)

Transition in: 0.00s

Visual:

Focus the search box and type "crash-safe". Show the matching row with a background highlight. The phrase appears in Notes but not in the title or URL.

Narration:

> Here I search for crash-safe. That phrase is not in the title or URL. It is only in my note. Tabnotes still finds it.

## 05. Close without losing context

Audio: `05-close-and-reopen.mp3` - 00:29.4 to 00:39.5 (10.08s)

Transition in: 0.00s

Visual:

Mark "Research resilient browser sessions" as Keep. Close it, pause on Closed, then reopen the same record with its note and tags intact.

Narration:

> Now I mark this tab to keep and close it. The page disappears, but the record stays. When I reopen it, the same note and tags come back.

## 06. Recovery

Audio: `06-recover-without-guessing.mp3` - 00:39.5 to 00:56.8 (17.32s)

Transition in: 0.00s

Visual:

Show Unmatched records. Open one unique crash page and one ambiguous workshop page. Run recovery. Highlight the uniquely reconnected row with a background color while the ambiguous pair stays Unmatched.

Narration:

> The crash case is deliberately cautious. These two restored workshop pages look equally plausible. Tabnotes leaves them Unmatched. The unique match reconnects. A wrong match would quietly attach my notes to the wrong page. I would rather see the uncertainty.

## 07. Local and portable

Audio: `07-local-and-portable.mp3` - 00:56.8 to 01:08.1 (11.23s)

Transition in: 0.00s

Visual:

Continue in the same side panel. Show Export JSON, Export TSV, Import JSON, and Live TSV. Do not open a file picker.

Narration:

> Everything stays in the browser. Tabnotes does not read page contents, send data to a server, or need an account. I can back it up as JSON, or export it as T S V.

## 08. Built with Codex

Audio: `08-built-with-codex.mp3` - 01:08.1 to 01:19.0 (10.95s)

Transition in: 0.28s

Visual:

Show the real public prompt, primary Codex session ID, commits, and the packaged-source search proving that the extension itself calls no AI API.

Narration:

> I built it with G P T five point six in the Codex C L I. The extension itself does not call an AI model. I started with rules rather than screens.

## 09. Rules became tests

Audio: `09-rules-to-tests.mp3` - 01:19.0 to 01:34.8 (15.80s)

Transition in: 0.00s

Visual:

Pair four product invariants with their real Vitest checks. Keep each rule and test readable long enough to scan.

Narration:

> A URL alone cannot prove identity. Uncertain matches stay uncertain. Browser refreshes must not destroy an edit. An old file write must not overwrite a newer one. Codex turned these into failing tests, the extension, and browser checks.

## 10. Five thousand records

Audio: `10-performance.mp3` - 01:34.8 to 01:45.9 (11.08s)

Transition in: 0.00s

Visual:

Animate the measured before state, 8.5 seconds and about 70,000 elements, into the bounded-window result, 149 milliseconds and fewer than 1,800 elements.

Narration:

> One test with five thousand records took eight point five seconds to render. We changed the table to render a small moving window. The same test then took a hundred and forty-nine milliseconds.

## 11. The demo found another bug

Audio: `11-demo-found-a-bug.mp3` - 01:45.9 to 02:00.2 (14.29s)

Transition in: 0.00s

Visual:

Show the real crash-recovery commit, the close-action regression test, and a fresh test run ending at 128 passed.

Narration:

> Then the real crash found the recovery gap. And while I was creating these submission images in a clean browser profile, the demo found another close-versus-refresh race. Fair. We fixed it and added the hundred and twenty-eighth test.

## 12. Closing

Audio: silent - 02:00.2 to 02:01.4 (1.20s)

Transition in: 0.35s

Visual:

Silent dark end card. Show only "Tabnotes" and "Your browser forgets. Tabnotes doesn't."

Narration:

> _(Silence.)_

Total video timeline: **02:01.4 (121.37s)**
