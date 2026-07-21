# Narration

Browsers are good at remembering URLs. They are bad at remembering why twenty open tabs mattered.

These are synthetic local pages, but the pattern is familiar: research to finish, workshop examples to revisit, a weekend route, a home task, and something worth reading later.

Tabnotes turns that pile into durable browser working memory. Every tab becomes a searchable row. I can add notes, tags, a next action, a priority, or another custom field without changing the page itself.

Here I search for `crash-safe`. That phrase is not in the page title or URL. It exists only in my note, and Tabnotes finds the thought immediately.

Now I mark this research tab to keep and close it. The tab is gone, but the record, note, tags, and action remain. Clicking the title reopens the page and reconnects the same durable identity.

Recovery is deliberately conservative. After a browser crash, restored tabs do not always keep stable browser IDs, titles, order, or URLs. Tabnotes reconnects a record only when the evidence is unique. These two workshop outlines are equally plausible, so it refuses to guess and leaves them visibly Unmatched. A wrong match would quietly attach the wrong notes to the wrong page; visible uncertainty is safer.

All of this stays local. Tabnotes reads no page contents, sends nothing to a server, and needs no account. JSON provides a complete portable backup, while TSV creates a spreadsheet-friendly snapshot or an optional live local file.

GPT-5.6 in Codex was the engineering workflow, not a label added at the end. We began with explicit invariants - durable identity, no URL-only matching, no speculative recovery, preserved edits, and serialized file writes - and converted them into failing tests, implementation, browser checks, and measured iteration.

A 5,000-record test exposed an 8.5-second table mount. Windowed rendering reduced that measured mount to 149 milliseconds. A real browser crash later exposed recovery gaps and led to the manual recovery workflow and regression coverage.

The project entered this submission with a 127-test gate. Isolated asset capture found one real close-versus-refresh race; v0.1.1 adds its regression test and now passes 128.

Browsers remember URLs. Tabnotes remembers why they mattered.
