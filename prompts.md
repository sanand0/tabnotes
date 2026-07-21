# tabnotes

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
