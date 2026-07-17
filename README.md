# Tabnotes

Tabnotes is a self-contained Chrome/Edge Manifest V3 side-panel extension: one searchable table for current tabs and durable tab notes, plus an optional one-way live TSV of active tabs. It uses no content scripts, server, remote assets, native messaging, framework, or build step.

## Install

1. Open `chrome://extensions` or `edge://extensions` and enable **Developer mode**.
2. Choose **Load unpacked** and select this directory (`/home/vscode/code/tabnotes` in this checkout).
3. Pin Tabnotes if desired, then click its toolbar button to open the side panel.

The manifest requests only:

- `tabs` — read tab metadata and focus, close, reload, duplicate, pin, mute, discard, move, and group selected tabs.
- `tabGroups` — read group names/colours and create, update, move, or remove group membership.
- `sidePanel` — host the manager beside the browser.
- `storage` — keep small view settings and a browser-session marker. Durable records and the selected file handle live in extension-origin IndexedDB.
- `favicon` — render site icons through the browser's private `_favicon` endpoint without requesting host access or loading cross-origin image URLs directly.
- `webNavigation` — capture a newly opened navigation target and its source record before either tab navigates or closes.
- `sessions` — associate retained single-tab closes with Chrome/Edge recent sessions and restore the same permanent Tabnotes record when possible.

There are no host permissions; Tabnotes cannot read page contents.

## Records and recovery

Each logical tab gets a permanent UUID. `active` records are attached to a current browser `tab.id`; `closed` records were observed closing; `unmatched` records were active before a restart/crash but could not be reattached with high confidence. User data, explicit **Keep** status, and once-retained records are never automatically deleted. Permanent deletion requires confirmation.

Within one browser session, association by `tab.id` is exact even when the MV3 worker sleeps. Across a real browser restart, tab IDs are not trusted: Tabnotes compares persisted URL/title/order/group/pin/opener/neighbour snapshots, reattaches only a unique high-confidence match, retains ambiguous old records as `unmatched`, and creates records for genuinely new tabs.

`Opened` is exact when Tabnotes observes `tabs.onCreated`. Tabs already present on installation are stamped when first observed and show **First seen by Tabnotes** because their true opening time is unavailable. `Last active` is the maximum browser-provided `tab.lastAccessed` value; snapshots never advance it merely because a tab is active. `Last viewed` changes only when a tab becomes active in the focused window, a window gains focus, or Tabnotes focuses the tab.

Reliable new-tab lineage is stored immutably as the permanent source record ID plus the source URL/title, time, and method. `webNavigation.onCreatedNavigationTarget` is primary, `openerTabId` is the fallback, and Tabnotes duplicates explicitly use `duplicate`. Typed URLs, bookmarks, external launches, and restored sessions remain `unknown` when no reliable source exists. Later navigation or opener closure does not rewrite this history.

For a retained close, Tabnotes conservatively stores a matching temporary `sessionId` from `sessions.getRecentlyClosed()`. Reopening prefers `sessions.restore()` and preserves the original record ID, `openedAt`, fields, `lastClosedAt`, and increments `reopenCount`/`lastReopenedAt`. Native Undo Close is correlated only when session-change timing, URL, title, and structural context identify one high-confidence record; URL equality alone is never enough.

## Table, fields, and actions

Global search covers title, URL, group, Tags, Notes, and textual custom fields. Quick status filters, per-column type-aware filters, three-state sorting, persisted column widths/visibility/order, result counts, selection, bulk actions, and the row **More**/keyboard context menu share the same filtered record set. Title is the primary action: it focuses an active tab or reopens and reattaches an archived record; Ctrl/Cmd-click creates an unassociated new tab.

Archived titles carry Unicode status markers (**🔴 Closed**, **🟡 Unmatched**), while active titles remain unmarked; matching row cues keep similar URLs distinguishable. `Last viewed` advances only after the focused tab remains unchanged for five seconds. The interface uses 150% of its original type scale. Dragged columns can collapse to 12 px; narrow headers hide their filter/sort ornaments until widened again. `Last viewed` is visible by default, while `Last active` and `Opened from` start hidden and can be shown from the column chooser.

Settings starts with **Notes** (long text) and **Tags**. Fields have stable IDs and can be added, renamed, configured, hidden, reordered, or explicitly deleted. Supported types are text, long text, tags, number, date, checkbox, and select. Deleting a field and all its values requires confirmation.

Browser APIs support focus, close, reload, duplicate, pin/unpin, mute/unmute, discard, move to a window, create a window, group/ungroup, and copy URLs. Archived records can be reopened, attached to an empty active temporary record, kept, exported, or explicitly deleted. Tabnotes does not emulate unsupported native-tab-menu features such as sending tabs to another device.

## Live TSV and backups

**Choose TSV file** must run from a panel click because the browser requires a user gesture. The serializable file handle is stored in IndexedDB. While read/write permission remains granted, the service worker rewrites the complete active-tab TSV only when generated content changes, including while the panel is closed. Writes are serialized and locked so older content cannot overwrite newer content. Some browser restarts revoke the grant; the panel then shows that reauthorization is required. External TSV edits are never imported.

TSV values escape backslash, tab, carriage return, and newline as `\\`, `\t`, `\r`, and `\n`. Fixed machine-friendly browser columns—including access, close/reopen, and all provenance fields—precede custom fields in configured order; changing fields changes the header automatically.

Live TSV is not the database. **Export JSON** includes the schema version, field definitions, every status, associations, timestamps, settings, and unknown compatible keys. **Export TSV** is a readable snapshot of every durable record. JSON import validates before committing, merges by stable record/field IDs, and reports conflicts instead of silently overwriting them.

## Architecture and schema

- `manifest.json` loads `background.js` as an MV3 module worker and `sidepanel.html` as the single UI.
- IndexedDB database `tabnotes`, store `key-value`, contains schema-versioned state and the live file handle. The current record schema version is 3; schema-2 records migrate in place with null/unknown continuity defaults and no field loss. Unsupported newer versions are refused instead of silently downgraded.
- `chrome.storage.local` contains only view/column settings; `chrome.storage.session` distinguishes worker wake from a new browser session.
- Browser events are dirty signals. A debounced authoritative `tabs.query`/`tabGroups.query` snapshot is persisted before UI notification or live export.
- Pure ESM modules implement records, reconciliation, queries, serialization, actions, keyed table updates, and write coalescing. All JavaScript uses `// @ts-check`.

## Tests

Run `npm test`. The Vitest/jsdom suite covers durable lifecycle and migrations, browser access semantics, immutable provenance, exact and restart associations, conservative session matching, ambiguous/rejected recovery, fields and queries, filters/sorting, editing preservation, action dispatch, TSV/JSON, serialized writes, DOM wiring, and a 5,000-record query benchmark. Browser validation used Edge CDP at `localhost:9222`; the exact results are recorded in `PLAN.md`.

## Verified limitations

- Browsers do not expose the historical open time of tabs that predate installation, so those times are approximate.
- File write permission may need a fresh panel gesture after a restart; no browser API can silently bypass that security decision.
- Restart matching deliberately prefers an `unmatched` record over a risky automatic attachment. Identical tabs without discriminating neighbours/opener context may require manual attachment.
- Session continuity is intentionally limited to a single closed tab. Whole-window restore is left to the browser because attaching every restored window tab safely needs substantially more correlation machinery.
- Tabnotes-initiated `sessions.restore()` is automated in the Edge check. Native Ctrl+Shift+T still needs a manual keyboard verification because CDP cannot prove that the browser-native command, rather than an extension API call, initiated restoration.
- Browser-native features without direct extension APIs are intentionally omitted.
