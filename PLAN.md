# Tabnotes implementation plan

Done means the unpacked MV3 extension, durable schema, side-panel UI, live TSV pipeline, imports/exports, tests, and documentation are present; access timestamps reflect browser evidence rather than refreshes; opener provenance and single-tab session restoration preserve durable identity; automated checks pass; 5,000-record performance is measured; and browser checks are either evidenced through Edge CDP or listed as blocked with exact manual steps.

1. [completed] Establish the baseline and architecture.
   - Inspect the empty repository, browser/CDP availability, and relevant platform constraints.
   - Choose the smallest module split and record explicit verification boundaries.

2. [completed] Write failing tests for durable records and reconciliation.
   - Cover creation, exact session association, opened-time semantics, updates, restart matching, closure retention, reopen/attach, duplication, deletion, and migrations.
   - Run the tests and record the expected initial failures before implementation.

3. [completed] Write failing tests for fields, queries, UI behavior, exports, and write serialization.
   - Cover every field type, filters/sorts, persisted columns, actions, editing preservation, TSV/JSON, conflicts, and 5,000-record performance.
   - Use jsdom for observable DOM behavior and deterministic API stubs.

4. [completed] Implement the versioned durable data core.
   - Use IndexedDB for the migration-friendly database and file handle, with `chrome.storage.local` only for small view settings.
   - Implement one record model, field definitions, lifecycle invariants, reconciliation, import validation/merge, and pure query/serialization helpers.

5. [completed] Implement the MV3 service worker and live TSV pipeline.
   - Treat browser events as debounced dirty signals, rebuild authoritative snapshots, persist before broadcasting/exporting, and serialize deduplicated writes.
   - Implement browser-backed tab/window/group operations with safe conflict and confirmation boundaries.

6. [completed] Implement the side-panel table and settings UI.
   - Build a dense responsive table with sticky headers, editable custom columns, persisted resizing/order/visibility, sorting, filters, selection, menus, exports/imports, and file status.
   - Preserve focused editor DOM and selection during keyed incremental refreshes; support keyboard and touch equivalents.

7. [completed] Make all automated tests pass and measure performance.
   - Run Vitest, formatting, lint/type checks, DOM/accessibility tests, and a reproducible 5,000-record benchmark.
   - Fix root causes and record exact counts/timings.

8. [completed] Verify the extension through Edge CDP.
   - Attempt automatic unpacked loading, then inspect DOM, console, storage, screenshots, and generated files.
   - Exercise requested lifecycle, field, filter, action, persistence, export/import, and responsiveness workflows; clearly separate what CDP cannot verify.

9. [completed] Document installation, behavior, architecture, tests, and limitations.
   - Add a concise README for Chrome and Edge, permissions, statuses, recovery/opened semantics, fields, workflows, TSV, import/export, schema, and verified limitations.

10. [completed] Final audit and handoff.
    - Re-run all checks from a clean extension state, review permissions and destructive paths, update this plan with outcomes, and summarize exact evidence and remaining risks.

11. [completed] Add durable access, provenance, and restored-tab continuity.
    - First add focused failing tests for `lastAccessed`, focused-window viewing, immutable opener capture, duplicate lineage, session restore/correlation, exports, and the schema-2 migration.
    - Migrate the existing record model in place, add only the required browser event handlers and permissions, and expose the new table columns without changing the renderer architecture.
    - Verify automated Tabnotes restore through Edge CDP; report native Ctrl+Shift+T separately when browser automation cannot prove the keyboard-native path.

12. [in progress] Prepare and publish the OpenAI Build Week v0.1.1 submission.
    - Preserve the user-authored README, licence, and prompt history while improving the end-user release story.
    - Generate schema-validated synthetic data, capture only the real extension in an isolated temporary browser profile, and compose/audit the judge gallery.
    - Add the reproducible asset and video packages, run every local gate, publish v0.1.1 through the existing workflow, and verify the public ZIP in a second clean profile when feasible.

## Progress log

- 2026-07-21: Build Week submission baseline confirmed at 127/127 tests; refreshed `origin/main` matched local `main`, GitHub authentication worked, and only the user-authored README, licence, and prompt history were uncommitted.
- 2026-07-21: Generated and production-validated 24 synthetic records (8 active, 12 closed, 4 unmatched) plus 25 local pages. Isolated capture discovered a real close-versus-refresh race that could turn an intentional close into Unmatched; a focused regression now covers the convergence fix.
- 2026-07-21: Captured nine real extension states in a disposable Playwright Chromium profile and composed/visually inspected eight metadata-stripped 1500 x 1000 PNGs. The final PII/confidentiality and release verification results are recorded with the submission package.
- 2026-07-13: Required skills read in full. Repository contains only untracked `prompts.md`; branch has no commits. Edge 149 CDP is reachable at `localhost:9222`.
- 2026-07-13: Locked the minimal module boundaries: pure model/reconciliation/query/serialization/action helpers, one keyed table renderer, an MV3 service worker, and IndexedDB only for the persisted file handle. Core and UI tests are being written independently before production code.
- 2026-07-13: Platform probe on Edge 149 found CDP `Extensions.loadUnpacked` support. The side panel will own picker/permission gestures; the service worker will retrieve the IndexedDB handle and write only when `queryPermission({mode: "readwrite"})` is granted, surfacing reauthorization otherwise.
- 2026-07-13: Test-first baseline completed: five suites initially failed on absent production modules. Pure core/query/table/action/serialization/writer implementation now passes 86/86 tests in 953 ms.
- 2026-07-13: MV3 worker, IndexedDB store, session epoch, browser event synchronization, live writer, side-panel UI, generic fields, filters, selection/actions, imports/exports, and documentation implemented. Merged suite passes 102/102.
- 2026-07-13: Measured 5,000-row DOM before windowing at 8,563 ms mount, 5,366 ms refresh, and 70,064 elements. A 120-row virtual window reduced the same probe to 149 ms mount, 75 ms refresh, and 1,748 elements; regression coverage now asserts bounded DOM.
- 2026-07-13: Scoped the continuity correction as schema version 3: browser-sourced active time, explicit focused-window viewed time, immutable provenance, and conservative single-tab session restoration. Existing IDs, reconciliation, table renderer, and export/import architecture remain in place.
- 2026-07-13: Added schema-3 migration, monotonic `tab.lastAccessed`, focused-window `lastViewedAt`, immutable navigation/opener/duplicate provenance, recent-session association, idempotent single-tab restore, native-restore correlation, TSV columns, and default Last viewed/hidden Last active + Opened from columns.
- 2026-07-13: Added 150% typography and accessible Active/Closed/Unmatched badges plus row-edge cues. Strict `<col>` widths render Title/Group/Tags down to 12 px; resize-release clicks are suppressed so dragging cannot sort.
- 2026-07-13: Final automated gate: formatting, syntax, JS type checking, `git diff --check`, and 119/119 Vitest/jsdom tests passed. The 5,000-record renderer remains bounded to 120 rows.
- 2026-07-13: Edge 149 CDP evidence: unfocused activation left viewed null; active time exactly equalled `tab.lastAccessed` and stayed stable after refresh; navigation-target provenance survived source closure; duplicate lineage was distinct; session restore kept ID/openedAt/Notes with reopenCount 1; Title rendered at 12 px without sorting; root/header type was 19.5/16.5 px; Axe reported 0 violations, 1 manual incomplete, and 42 passes.
- 2026-07-13: Native Ctrl+Shift+T remains a manual verification item because CDP cannot prove the native keyboard command initiated the restore. Whole-window session restoration is intentionally unsupported. Browser verification cleanup finished at schema 3 with 115 active, 2 pre-existing closed, 0 unmatched, and 0 marked synthetic records.

## Architecture decisions

- IndexedDB stores one schema-versioned state object plus the serializable TSV file handle; `chrome.storage.local` is reserved for small view settings. Records carry a `retainedEver` invariant so an archived record is never later auto-pruned merely because its values were cleared.
- Exact `tab.id` association wins within a live service-worker session. Startup reconciliation scores only the previously-active candidate set using ordered neighbours and structural metadata; URL equality alone is never sufficient, and non-unique best candidates remain `unmatched`.
- Browser events only schedule an authoritative `tabs.query` plus `tabGroups.query` snapshot. Mutations are serialized through one state transaction queue, persisted before UI broadcasts or file writes.
- The table uses stable record-keyed rows and cell-level updates. An active editor is never replaced, which preserves its uncommitted value and DOM selection during browser refreshes.
- Live TSV contains active records only and is complete-file rewritten when its escaped content hash/string changes. The writer queue coalesces pending content so completion of an older write cannot overwrite newer state.
