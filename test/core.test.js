// @ts-check

import { describe, expect, it } from "vitest";

import {
  CURRENT_SCHEMA_VERSION,
  closeRecord,
  createField,
  createInitialState,
  createRecordFromTab,
  deleteField,
  deleteRecords,
  duplicateRecord,
  findRecordByTabId,
  migrateState,
  captureOpenedFrom,
  markRecordViewed,
  reopenRecord,
  renameField,
  updateRecordFromTab,
} from "../src/model.js";
import {
  buildSnapshots,
  reconcileRestoredTabs,
  reconcileStartup,
} from "../src/reconcile.js";

const NOW = "2026-07-13T10:00:00.000Z";
const LATER = "2026-07-13T11:00:00.000Z";

const tab = (overrides = {}) => ({
  id: 41,
  windowId: 2,
  index: 3,
  groupId: -1,
  openerTabId: 7,
  title: "Durable tabs",
  url: "https://example.test/article",
  pinned: false,
  mutedInfo: { muted: false },
  audible: false,
  discarded: false,
  active: false,
  ...overrides,
});

const record = (overrides = {}) =>
  createRecordFromTab(tab(), {
    id: "record-1",
    now: NOW,
    approximateOpenedAt: false,
    ...overrides,
  });

describe("durable records", () => {
  it("uses tab.lastAccessed monotonically and never advances merely because a snapshot is active", () => {
    const accessed = Date.parse("2026-07-13T09:30:00.000Z");
    const original = createRecordFromTab(tab({ lastAccessed: accessed }), {
      id: "accessed",
      now: NOW,
    });
    const refreshed = updateRecordFromTab(
      original,
      tab({ active: true, lastAccessed: undefined }),
      { now: LATER },
    );
    const stale = updateRecordFromTab(
      refreshed,
      tab({ lastAccessed: accessed - 60_000 }),
      { now: LATER },
    );
    expect(original.lastActiveAt).toBe("2026-07-13T09:30:00.000Z");
    expect(refreshed.lastActiveAt).toBe(original.lastActiveAt);
    expect(stale.lastActiveAt).toBe(original.lastActiveAt);
  });

  it("records focused-window viewing monotonically and separately from active time", () => {
    const original = record();
    const viewed = markRecordViewed(original, LATER);
    expect(viewed.lastViewedAt).toBe(LATER);
    expect(viewed.lastActiveAt).toBe(original.lastActiveAt);
    expect(markRecordViewed(viewed, NOW).lastViewedAt).toBe(LATER);
  });

  it("creates a complete durable record for a newly observed tab", () => {
    expect(record()).toMatchObject({
      id: "record-1",
      status: "active",
      tabId: 41,
      openedAt: NOW,
      openedAtApproximate: false,
      createdAt: NOW,
      updatedAt: NOW,
      retainedEver: false,
      keep: false,
      fields: {},
      lastKnown: {
        windowId: 2,
        index: 3,
        groupId: -1,
        openerTabId: 7,
        title: "Durable tabs",
        url: "https://example.test/article",
        pinned: false,
        muted: false,
        audible: false,
        discarded: false,
      },
    });
  });

  it("associates exactly by tab.id within a browser session", () => {
    const records = [record(), record({ id: "record-2" })];
    records[1].tabId = 99;

    expect(findRecordByTabId(records, 41)?.id).toBe("record-1");
    expect(findRecordByTabId(records, 99)?.id).toBe("record-2");
    expect(findRecordByTabId(records, 100)).toBeUndefined();
  });

  it("records an exact opened time from tabs.onCreated", () => {
    const created = createRecordFromTab(tab(), {
      id: "created",
      now: NOW,
      approximateOpenedAt: false,
    });

    expect(created.openedAt).toBe(NOW);
    expect(created.openedAtApproximate).toBe(false);
  });

  it("marks pre-existing tabs with an approximate first-seen time", () => {
    const firstSeen = createRecordFromTab(tab(), {
      id: "first-seen",
      now: NOW,
      approximateOpenedAt: true,
    });

    expect(firstSeen.openedAt).toBe(NOW);
    expect(firstSeen.openedAtApproximate).toBe(true);
  });

  it("updates navigation and browser metadata without changing identity or opened time", () => {
    const original = { ...record(), fields: { notes: "Keep this" } };
    const updated = updateRecordFromTab(
      original,
      tab({
        title: "A new title",
        url: "https://example.test/next",
        windowId: 5,
        index: 0,
        groupId: 8,
        pinned: true,
        mutedInfo: { muted: true },
        audible: true,
        discarded: true,
      }),
      { now: LATER, lastActiveAt: LATER },
    );

    expect(updated).toMatchObject({
      id: "record-1",
      tabId: 41,
      openedAt: NOW,
      lastActiveAt: LATER,
      fields: { notes: "Keep this" },
      updatedAt: LATER,
      lastKnown: {
        title: "A new title",
        url: "https://example.test/next",
        windowId: 5,
        index: 0,
        groupId: 8,
        pinned: true,
        muted: true,
        audible: true,
        discarded: true,
      },
    });
  });
});

describe("restart and crash reconciliation", () => {
  it("drops a snapshot-less provisional tab that vanished during restore", () => {
    const provisional = record();
    expect(provisional.snapshot).toBeNull();

    const result = reconcileStartup([provisional], [], { now: LATER });

    expect(result.records).toEqual([]);
  });

  it("reconciles a delayed browser restore without losing the durable record", () => {
    const previous = record();
    previous.fields.notes = "Keep this note";
    previous.snapshot = buildSnapshots([tab()]).get(tab().id);
    const unmatched = reconcileStartup([previous], [], { now: LATER }).records;
    const current = tab({ id: 900 });
    const temporary = createRecordFromTab(current, {
      id: "temporary",
      now: LATER,
    });
    // A replacement can itself become unmatched during a later restore wave.
    temporary.retainedEver = true;

    const result = reconcileRestoredTabs([...unmatched, temporary], [current], {
      now: LATER,
      snapshots: buildSnapshots([current]),
    });

    expect(result.matches).toEqual([
      { tabId: 900, recordId: "record-1", confidence: "high" },
    ]);
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      id: "record-1",
      status: "active",
      tabId: 900,
      fields: { notes: "Keep this note" },
      snapshot: { tabId: 900 },
    });

    const repeated = reconcileRestoredTabs(result.records, [current], {
      now: LATER,
      snapshots: buildSnapshots([current]),
    });
    expect(repeated.matches).toEqual([]);
    expect(repeated.records).toEqual(result.records);
  });

  it("recovers unmatched records from every restore wave", () => {
    const firstPage = tab({
      title: "First restored page",
      url: "https://first.test/",
    });
    const first = {
      ...record(),
      status: "unmatched",
      tabId: null,
      updatedAt: NOW,
      snapshot: {
        url: firstPage.url,
        title: firstPage.title,
      },
    };
    const secondPage = tab({
      id: 42,
      title: "Second restored page",
      url: "https://second.test/",
    });
    const second = {
      ...structuredClone(first),
      id: "record-2",
      updatedAt: LATER,
      snapshot: {
        url: secondPage.url,
        title: secondPage.title,
      },
    };
    const tabs = [firstPage, secondPage];
    const snapshots = new Map([
      [41, { ...first.snapshot, tabId: 41 }],
      [42, { ...second.snapshot, tabId: 42 }],
    ]);
    const temporary = tabs.map((current, index) =>
      createRecordFromTab(current, { id: `temporary-${index}`, now: LATER }),
    );

    const result = reconcileRestoredTabs([first, second, ...temporary], tabs, {
      now: LATER,
      snapshots,
    });

    expect(result.matches).toEqual([
      { tabId: 41, recordId: "record-1", confidence: "high" },
      { tabId: 42, recordId: "record-2", confidence: "high" },
    ]);
    expect(result.records.map(({ id }) => id).sort()).toEqual([
      "record-1",
      "record-2",
    ]);
  });

  it("recovers a closed pre-crash identity and removes its restore shadow", () => {
    const previous = record();
    previous.fields.notes = "Keep the original identity";
    previous.snapshot = {
      url: previous.lastKnown.url,
      title: previous.lastKnown.title,
      previousUrl: "https://before.test/",
      nextUrl: "https://after.test/",
    };
    const closed = closeRecord(previous, { now: LATER });
    const current = tab({ id: 900, title: "Title changed after restore" });
    const shadow = createRecordFromTab(tab(), {
      id: "restore-shadow",
      now: LATER,
      approximateOpenedAt: false,
    });
    shadow.status = "unmatched";
    shadow.tabId = null;
    shadow.retainedEver = true;
    const temporary = createRecordFromTab(current, {
      id: "temporary",
      now: LATER,
    });

    const result = reconcileRestoredTabs(
      [closed, shadow, temporary],
      [current],
      {
        now: LATER,
        snapshots: new Map([
          [
            current.id,
            {
              url: current.url,
              title: current.title,
              previousUrl: "https://before.test/",
              nextUrl: "https://after.test/",
            },
          ],
        ]),
        includeClosed: true,
        allowExactUrl: true,
      },
    );

    expect(result.matches).toEqual([
      { tabId: 900, recordId: "record-1", confidence: "high" },
    ]);
    expect(result.records).toEqual([
      expect.objectContaining({
        id: "record-1",
        status: "active",
        tabId: 900,
        closedAt: null,
        fields: { notes: "Keep the original identity" },
      }),
    ]);
  });

  it("leaves ambiguous matches and active records with user data untouched", () => {
    const current = tab({ id: 900 });
    const first = {
      ...record(),
      status: "unmatched",
      tabId: null,
      snapshot: buildSnapshots([tab()]).get(tab().id),
    };
    const second = {
      ...structuredClone(first),
      id: "record-2",
    };
    const temporary = createRecordFromTab(current, {
      id: "temporary",
      now: LATER,
    });

    const ambiguous = reconcileRestoredTabs(
      [first, second, temporary],
      [current],
      { now: LATER, snapshots: buildSnapshots([current]) },
    );
    expect(ambiguous.matches).toEqual([]);
    expect(ambiguous.ambiguous).toHaveLength(1);
    expect(ambiguous.records).toHaveLength(3);

    temporary.fields.notes = "Added after restore";
    const conflict = reconcileRestoredTabs([first, temporary], [current], {
      now: LATER,
      snapshots: buildSnapshots([current]),
    });
    expect(conflict.matches).toEqual([]);
    expect(conflict.conflicts).toEqual([
      { tabId: 900, recordId: "record-1", activeRecordId: "temporary" },
    ]);
    expect(conflict.records).toHaveLength(2);
  });

  it("reattaches a uniquely high-confidence ordered snapshot match", () => {
    const previous = record();
    previous.snapshot = {
      url: previous.lastKnown.url,
      title: previous.lastKnown.title,
      windowId: 2,
      index: 3,
      groupId: -1,
      pinned: false,
      openerUrl: "https://example.test/list",
      previousUrl: "https://example.test/before",
      nextUrl: "https://example.test/after",
    };
    const current = tab({ id: 900 });

    const result = reconcileStartup([previous], [current], {
      now: LATER,
      snapshots: new Map([[900, { ...previous.snapshot, tabId: 900 }]]),
      createId: () => "new-record",
    });

    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      id: "record-1",
      tabId: 900,
      status: "active",
      openedAt: NOW,
    });
    expect(result.matches).toEqual([
      { tabId: 900, recordId: "record-1", confidence: "high" },
    ]);
  });

  it("reattaches a unique exact page before startup snapshots are populated", () => {
    const previous = record();
    previous.snapshot = null;

    const result = reconcileStartup([previous], [tab({ id: 900 })], {
      now: LATER,
      snapshots: new Map([[900, { url: tab().url, title: tab().title }]]),
      createId: () => "new-record",
    });

    expect(result.matches).toEqual([
      { tabId: 900, recordId: "record-1", confidence: "high" },
    ]);
    expect(result.records).toHaveLength(1);
  });

  it("reattaches when one page attribute drifts between the same neighbours", () => {
    const previous = record();
    previous.snapshot = {
      url: `${tab().url}?pli=1`,
      title: tab().title,
      previousUrl: "https://before.test",
      nextUrl: "https://after.test",
    };

    const result = reconcileStartup([previous], [tab({ id: 900 })], {
      now: LATER,
      snapshots: new Map([
        [
          900,
          {
            url: tab().url,
            title: tab().title,
            previousUrl: "https://before.test",
            nextUrl: "https://after.test",
          },
        ],
      ]),
      createId: () => "new-record",
    });

    expect(result.matches).toEqual([
      { tabId: 900, recordId: "record-1", confidence: "high" },
    ]);
    expect(result.records).toHaveLength(1);
  });

  it("preserves ambiguous old records as unmatched and creates a new record", () => {
    const first = record();
    const second = record({ id: "record-2" });
    first.snapshot = {
      url: tab().url,
      title: tab().title,
      pinned: false,
      previousUrl: "https://before.test",
      nextUrl: "https://after.test",
    };
    second.snapshot = {
      url: tab().url,
      title: tab().title,
      pinned: false,
      previousUrl: "https://before.test",
      nextUrl: "https://after.test",
    };

    const result = reconcileStartup([first, second], [tab({ id: 900 })], {
      now: LATER,
      snapshots: new Map([
        [
          900,
          {
            url: tab().url,
            title: tab().title,
            pinned: false,
            previousUrl: "https://before.test",
            nextUrl: "https://after.test",
          },
        ],
      ]),
      createId: () => "new-record",
    });

    expect(result.records).toHaveLength(3);
    expect(
      result.records.filter(({ status }) => status === "unmatched"),
    ).toHaveLength(2);
    expect(result.records.find(({ id }) => id === "new-record")).toMatchObject({
      status: "active",
      tabId: 900,
      openedAt: LATER,
      openedAtApproximate: true,
    });
    expect(result.ambiguous).toEqual([
      { tabId: 900, recordIds: ["record-1", "record-2"] },
    ]);
  });

  it("rejects URL-only matches, preserving the old record and creating a new one", () => {
    const previous = record();
    previous.snapshot = {
      url: tab().url,
      title: "Old title",
      windowId: 2,
      index: 3,
    };
    const current = tab({
      id: 900,
      title: "Unrelated new visit",
      windowId: 8,
      index: 0,
    });

    const result = reconcileStartup([previous], [current], {
      now: LATER,
      snapshots: new Map([[900, { url: tab().url }]]),
      createId: () => "new-record",
    });

    expect(result.records.find(({ id }) => id === "record-1")).toMatchObject({
      status: "unmatched",
      tabId: null,
    });
    expect(result.records.find(({ id }) => id === "new-record")).toMatchObject({
      status: "active",
      tabId: 900,
    });
    expect(result.rejected).toEqual([{ tabId: 900, recordIds: ["record-1"] }]);
  });

  it("rejects weak matches based only on common title and position signals", () => {
    const previous = record();
    previous.snapshot = {
      url: "chrome://newtab/",
      title: "New tab",
      index: 0,
      pinned: false,
    };
    const result = reconcileStartup(
      [previous],
      [tab({ id: 901, title: "New tab", index: 0 })],
      {
        now: LATER,
        snapshots: new Map([
          [
            901,
            {
              url: "chrome://new-tab-page/",
              title: "New tab",
              index: 0,
              pinned: false,
            },
          ],
        ]),
        createId: () => "new-record",
      },
    );
    expect(result.matches).toEqual([]);
    expect(result.records.find(({ id }) => id === "record-1")?.status).toBe(
      "unmatched",
    );
    expect(result.records.find(({ id }) => id === "new-record")?.tabId).toBe(
      901,
    );
  });

  it("does not greedily attach one old record when two current tabs match it equally", () => {
    const previous = record();
    previous.snapshot = {
      url: tab().url,
      title: tab().title,
      previousUrl: "https://before.test",
      nextUrl: "https://after.test",
    };
    const currentSnapshot = { ...previous.snapshot };
    let id = 0;
    const result = reconcileStartup(
      [previous],
      [tab({ id: 901 }), tab({ id: 902 })],
      {
        now: LATER,
        snapshots: new Map([
          [901, currentSnapshot],
          [902, currentSnapshot],
        ]),
        createId: () => `new-${++id}`,
      },
    );
    expect(result.matches).toEqual([]);
    expect(result.records.find(({ id }) => id === "record-1")?.status).toBe(
      "unmatched",
    );
    expect(
      result.records.filter(({ status }) => status === "active"),
    ).toHaveLength(2);
  });

  it("builds ordered snapshots with neighbours, opener, and group metadata", () => {
    const tabs = [
      tab({
        id: 1,
        index: 0,
        url: "https://before.test",
        openerTabId: undefined,
        groupId: 4,
      }),
      tab({
        id: 2,
        index: 1,
        url: "https://current.test",
        openerTabId: 1,
        groupId: 4,
      }),
      tab({
        id: 3,
        index: 2,
        url: "https://after.test",
        openerTabId: undefined,
        groupId: 4,
      }),
    ];
    expect(
      buildSnapshots(tabs, [{ id: 4, title: "Research", color: "blue" }]).get(
        2,
      ),
    ).toMatchObject({
      tabId: 2,
      openerUrl: "https://before.test",
      previousUrl: "https://before.test",
      nextUrl: "https://after.test",
      groupTitle: "Research",
      groupColor: "blue",
    });
  });

  it("marks a formerly active record unmatched when its tab is absent", () => {
    const previous = record();
    previous.snapshot = buildSnapshots([tab()]).get(tab().id);
    const result = reconcileStartup([previous], [], {
      now: LATER,
      snapshots: new Map(),
      createId: () => "unused",
    });

    expect(result.records).toEqual([
      expect.objectContaining({
        id: "record-1",
        status: "unmatched",
        tabId: null,
      }),
    ]);
  });
});

describe("closure, deletion, reopening, attaching, and duplication", () => {
  it("retains a closed record forever when it contains user data", () => {
    const noted = record();
    noted.fields = { notes: "Do not lose this" };
    const closed = closeRecord(noted, { now: LATER });

    expect(closed).toMatchObject({
      status: "closed",
      tabId: null,
      closedAt: LATER,
      retainedEver: true,
      fields: { notes: "Do not lose this" },
    });

    closed.fields = {};
    expect(closeRecord(closed, { now: LATER })).toMatchObject({
      retainedEver: true,
    });
  });

  it("retains an explicitly kept empty record", () => {
    const kept = record();
    kept.keep = true;

    expect(closeRecord(kept, { now: LATER })).toMatchObject({
      status: "closed",
      retainedEver: true,
      keep: true,
    });
  });

  it("removes an empty never-kept record when its tab closes", () => {
    expect(closeRecord(record(), { now: LATER })).toBeNull();
  });

  it("only permanent-deletes explicitly named durable records", () => {
    const kept = closeRecord(Object.assign(record(), { keep: true }), {
      now: LATER,
    });
    const another = closeRecord(
      Object.assign(record({ id: "record-2" }), { keep: true }),
      { now: LATER },
    );

    expect(
      deleteRecords([kept, another], ["record-1"], { confirmed: false }),
    ).toEqual([kept, another]);
    expect(
      deleteRecords([kept, another], ["record-1"], { confirmed: true }),
    ).toEqual([another]);
  });

  it("reopens a closed record without changing openedAt or custom values", () => {
    const archived = record();
    archived.status = "closed";
    archived.tabId = null;
    archived.closedAt = NOW;
    archived.retainedEver = true;
    archived.fields = { notes: "Read later", tags: ["research"] };

    const reopened = reopenRecord(archived, tab({ id: 501 }), { now: LATER });

    expect(reopened).toMatchObject({
      id: "record-1",
      status: "active",
      tabId: 501,
      openedAt: NOW,
      lastReopenedAt: LATER,
      closedAt: null,
      fields: { notes: "Read later", tags: ["research"] },
    });
  });

  it("reattaches an archived record to an empty temporary active record", () => {
    const archived = Object.assign(record(), {
      status: "closed",
      tabId: null,
      retainedEver: true,
      fields: { notes: "Restore me" },
    });
    const temporary = createRecordFromTab(tab({ id: 777 }), {
      id: "temporary",
      now: LATER,
      approximateOpenedAt: false,
    });

    const attached = reopenRecord(archived, tab({ id: 777 }), {
      now: LATER,
      replacing: temporary,
    });

    expect(attached).toMatchObject({
      id: "record-1",
      tabId: 777,
      status: "active",
    });
    expect(attached.replacedRecordId).toBe("temporary");
  });

  it("does not count the same restored tab twice when session correlation wins the race", () => {
    const alreadyAttached = {
      ...record(),
      status: "active",
      tabId: 777,
      lastReopenedAt: LATER,
      reopenCount: 1,
    };
    const repeated = reopenRecord(alreadyAttached, tab({ id: 777 }), {
      now: "2026-07-13T11:00:01.000Z",
    });
    expect(repeated.reopenCount).toBe(1);
    expect(repeated.lastReopenedAt).toBe(LATER);
  });

  it("refuses to overwrite a temporary active record containing user data", () => {
    const archived = Object.assign(record(), { status: "closed", tabId: null });
    const temporary = createRecordFromTab(tab({ id: 777 }), {
      id: "temporary",
      now: LATER,
      approximateOpenedAt: false,
    });
    temporary.fields = { notes: "Conflict" };

    expect(() =>
      reopenRecord(archived, tab({ id: 777 }), {
        now: LATER,
        replacing: temporary,
      }),
    ).toThrow(/user data|conflict/i);
  });

  it("refuses to displace an explicitly kept or previously retained temporary record", () => {
    const archived = Object.assign(record(), { status: "closed", tabId: null });
    const temporary = createRecordFromTab(tab({ id: 777 }), {
      id: "temporary",
      now: LATER,
      approximateOpenedAt: false,
    });
    temporary.keep = true;
    expect(() =>
      reopenRecord(archived, tab({ id: 777 }), {
        now: LATER,
        replacing: temporary,
      }),
    ).toThrow(/retained|conflict/i);
  });

  it("duplicates into a distinct record with a fresh openedAt and empty fields", () => {
    const source = record();
    source.fields = { notes: "Must not copy", tags: ["private"] };

    const duplicate = duplicateRecord(source, tab({ id: 502 }), {
      id: "record-copy",
      now: LATER,
    });

    expect(duplicate).toMatchObject({
      id: "record-copy",
      tabId: 502,
      status: "active",
      openedAt: LATER,
      openedAtApproximate: false,
      fields: {},
      openedFromRecordId: "record-1",
      openedFromUrl: "https://example.test/article",
      openedFromTitle: "Durable tabs",
      openedFromAt: LATER,
      openedFromMethod: "duplicate",
    });
    expect(duplicate.id).not.toBe(source.id);
  });

  it("captures opener provenance once and survives the opener closing or navigating", () => {
    const source = record();
    const destination = createRecordFromTab(tab({ id: 52 }), {
      id: "destination",
      now: LATER,
    });
    const captured = captureOpenedFrom(
      destination,
      source,
      "navigation-target",
      LATER,
    );
    source.lastKnown.title = "Changed later";
    source.lastKnown.url = "https://elsewhere.test";
    const unchanged = captureOpenedFrom(captured, source, "opener-tab", NOW);
    expect(unchanged).toMatchObject({
      openedFromRecordId: "record-1",
      openedFromUrl: "https://example.test/article",
      openedFromTitle: "Durable tabs",
      openedFromAt: LATER,
      openedFromMethod: "navigation-target",
    });
  });
});

describe("custom fields and migrations", () => {
  it("creates default Notes and Tags fields with stable machine IDs", () => {
    const state = createInitialState({ now: NOW });

    expect(state.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(state.fields).toEqual([
      expect.objectContaining({ id: "notes", name: "Notes", type: "longtext" }),
      expect.objectContaining({ id: "tags", name: "Tags", type: "tags" }),
    ]);
    expect(state.settings.launchMode).toBe("tab");
  });

  it.each(["text", "longtext", "tags", "number", "date", "checkbox", "select"])(
    "creates a %s field without a code-specific record shape",
    (type) => {
      const state = createInitialState({ now: NOW });
      const next = createField(state, {
        id: `field-${type}`,
        name: `Field ${type}`,
        type,
        options: type === "select" ? ["One", "Two"] : undefined,
        now: LATER,
      });

      expect(next.fields.at(-1)).toMatchObject({
        id: `field-${type}`,
        name: `Field ${type}`,
        type,
      });
    },
  );

  it("renames a field without changing its ID or stored values", () => {
    const state = createInitialState({ now: NOW });
    state.records = [{ ...record(), fields: { notes: "Persistent" } }];

    const renamed = renameField(state, "notes", "Commentary", { now: LATER });

    expect(renamed.fields.find(({ id }) => id === "notes")?.name).toBe(
      "Commentary",
    );
    expect(renamed.records[0].fields.notes).toBe("Persistent");
  });

  it("requires confirmation to delete a field and all of its values", () => {
    const state = createInitialState({ now: NOW });
    state.records = [{ ...record(), fields: { notes: "Persistent" } }];
    state.settings.columns = {
      order: ["title", "notes"],
      hidden: ["notes"],
      widths: { notes: 320 },
    };
    state.settings.view.filters = [
      { columnId: "notes", operator: "isNotEmpty" },
    ];
    state.settings.view.sort = { columnId: "notes", direction: "asc" };

    expect(
      deleteField(state, "notes", { confirmed: false, now: LATER }),
    ).toEqual(state);
    const deleted = deleteField(state, "notes", {
      confirmed: true,
      now: LATER,
    });
    expect(deleted.fields.some(({ id }) => id === "notes")).toBe(false);
    expect(deleted.records[0].fields).not.toHaveProperty("notes");
    expect(deleted.settings.columns).toEqual({
      order: ["title"],
      hidden: [],
      widths: {},
    });
    expect(deleted.settings.view.filters).toEqual([]);
    expect(deleted.settings.view.sort).toBeNull();
  });

  it("migrates legacy records while preserving unknown future-compatible data", () => {
    const legacy = {
      schemaVersion: 1,
      fields: [
        {
          id: "notes",
          name: "Notes",
          type: "longtext",
          extension: { color: "amber" },
        },
      ],
      records: [
        {
          id: "legacy-record",
          status: "closed",
          tabId: null,
          openedAt: NOW,
          fields: { notes: "Migrated" },
          retained: true,
          extension: { source: "future-version" },
        },
      ],
      settings: { extension: { density: "ultra" } },
    };

    const migrated = migrateState(legacy, { now: LATER });

    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.records[0]).toMatchObject({
      id: "legacy-record",
      openedAt: NOW,
      retainedEver: true,
      fields: { notes: "Migrated" },
      extension: { source: "future-version" },
    });
    expect(migrated.fields[0].extension).toEqual({ color: "amber" });
    expect(migrated.settings.extension).toEqual({ density: "ultra" });
  });

  it("migrates schema 2 access, closure, and provenance defaults without data loss", () => {
    const schema2 = createInitialState({ now: NOW });
    schema2.schemaVersion = 2;
    schema2.records = [
      {
        ...record(),
        status: "closed",
        tabId: null,
        closedAt: LATER,
        fields: { notes: "preserved" },
      },
    ];
    for (const key of [
      "lastViewedAt",
      "lastClosedAt",
      "reopenCount",
      "openedFromRecordId",
      "openedFromUrl",
      "openedFromTitle",
      "openedFromAt",
      "openedFromMethod",
    ])
      delete schema2.records[0][key];

    const migrated = migrateState(schema2, { now: LATER });
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.records[0]).toMatchObject({
      fields: { notes: "preserved" },
      lastViewedAt: null,
      lastClosedAt: LATER,
      reopenCount: 0,
      openedFromRecordId: null,
      openedFromUrl: "",
      openedFromTitle: "",
      openedFromAt: null,
      openedFromMethod: "unknown",
    });
  });

  it("normalizes legacy object-shaped view filters to an array", () => {
    const legacy = createInitialState({ now: NOW });
    legacy.settings.view.filters = {};
    expect(migrateState(legacy, { now: LATER }).settings.view.filters).toEqual(
      [],
    );
  });

  it("is idempotent when migrating the current schema", () => {
    const current = createInitialState({ now: NOW });
    current.records = [record()];

    expect(
      migrateState(migrateState(current, { now: LATER }), { now: LATER }),
    ).toEqual(migrateState(current, { now: LATER }));
  });

  it("refuses to downgrade an unsupported newer schema", () => {
    expect(() =>
      migrateState(
        {
          ...createInitialState({ now: NOW }),
          schemaVersion: CURRENT_SCHEMA_VERSION + 1,
        },
        { now: LATER },
      ),
    ).toThrow(/newer|unsupported/i);
  });
});
