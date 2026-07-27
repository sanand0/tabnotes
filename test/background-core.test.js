// @ts-check

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  applyLaunchMode,
  archiveRemovedTabs,
  archiveClosedActionRecords,
  buildOrderedSnapshots,
  createViewedThrottle,
  openStandaloneTab,
  synchronizeState,
} from "../background.js";
import { applySmallSettings } from "../src/db.js";
import { createInitialState, createRecordFromTab } from "../src/model.js";

const NOW = "2026-07-13T10:00:00.000Z";
const LATER = "2026-07-13T11:00:00.000Z";
const tab = (id, index, overrides = {}) => ({
  id,
  windowId: 1,
  index,
  groupId: -1,
  title: `Tab ${id}`,
  url: `https://example.test/${id}`,
  pinned: false,
  mutedInfo: { muted: false },
  active: false,
  ...overrides,
});

describe("authoritative browser snapshots", () => {
  afterEach(() => vi.useRealTimers());

  it("marks only the last tab viewed after five quiet seconds", () => {
    vi.useFakeTimers();
    const markViewed = vi.fn();
    const viewed = createViewedThrottle(markViewed);

    viewed.schedule(1);
    vi.advanceTimersByTime(4_999);
    expect(markViewed).not.toHaveBeenCalled();
    viewed.schedule(2);
    vi.advanceTimersByTime(5_000);

    expect(markViewed).toHaveBeenCalledOnce();
    expect(markViewed).toHaveBeenCalledWith(2);
  });

  it("cancels a pending view when the browser loses focus", () => {
    vi.useFakeTimers();
    const markViewed = vi.fn();
    const viewed = createViewedThrottle(markViewed);

    viewed.schedule(1);
    viewed.cancel();
    vi.advanceTimersByTime(5_000);

    expect(markViewed).not.toHaveBeenCalled();
  });

  it("normalizes stale small settings after overlaying IndexedDB state", () => {
    const state = createInitialState({ now: NOW });
    expect(
      applySmallSettings(state, {
        view: { ...state.settings.view, filters: {} },
      }).settings.view.filters,
    ).toEqual([]);
  });
  it("captures ordered neighbours, opener URL, and group metadata", () => {
    const tabs = [
      tab(1, 0),
      tab(2, 1, { openerTabId: 1, groupId: 8 }),
      tab(3, 2),
    ];
    const snapshots = buildOrderedSnapshots(tabs, [
      { id: 8, title: "Research", color: "blue" },
    ]);

    expect(snapshots.get(2)).toMatchObject({
      url: "https://example.test/2",
      previousUrl: "https://example.test/1",
      nextUrl: "https://example.test/3",
      openerUrl: "https://example.test/1",
      groupName: "Research",
      groupColor: "blue",
    });
  });

  it("keeps exact tab-id associations and creates approximate records only for unknown tabs", () => {
    const state = createInitialState({ now: NOW });
    state.records.push(
      createRecordFromTab(tab(1, 0), {
        id: "known",
        now: NOW,
        approximateOpenedAt: false,
      }),
    );

    const next = synchronizeState(
      state,
      [tab(1, 1, { title: "Navigated" }), tab(2, 0)],
      [],
      {
        now: LATER,
        createId: () => "new",
      },
    );

    expect(next.records.find(({ id }) => id === "known")).toMatchObject({
      tabId: 1,
      openedAt: NOW,
      openedAtApproximate: false,
      lastKnown: { index: 1, title: "Navigated" },
    });
    expect(next.records.find(({ id }) => id === "new")).toMatchObject({
      tabId: 2,
      openedAt: LATER,
      openedAtApproximate: true,
    });
  });

  it("preserves a missing formerly-active record as unmatched", () => {
    const state = createInitialState({ now: NOW });
    const missing = createRecordFromTab(tab(1, 0), {
      id: "missing",
      now: NOW,
      approximateOpenedAt: false,
    });
    missing.snapshot = buildOrderedSnapshots([tab(1, 0)], []).get(1);
    state.records.push(missing);

    const next = synchronizeState(state, [], [], { now: LATER });
    expect(next.records).toEqual([
      expect.objectContaining({
        id: "missing",
        status: "unmatched",
        tabId: null,
        retainedEver: true,
      }),
    ]);
  });

  it("archives a retained close action after refresh races it to unmatched", () => {
    const state = createInitialState({ now: NOW });
    const selected = createRecordFromTab(tab(1, 0), {
      id: "selected",
      now: NOW,
    });
    selected.status = "unmatched";
    selected.tabId = null;
    selected.keep = true;
    const untouched = createRecordFromTab(tab(2, 1), {
      id: "untouched",
      now: NOW,
    });
    state.records.push(selected, untouched);

    const next = archiveClosedActionRecords(state, ["selected"], {
      now: LATER,
    });

    expect(next.records.find(({ id }) => id === "selected")).toMatchObject({
      status: "closed",
      tabId: null,
      closedAt: LATER,
      retainedEver: true,
    });
    expect(next.records.find(({ id }) => id === "untouched")).toEqual(
      untouched,
    );
  });

  it("archives every retained tab when its browser window closes", () => {
    const state = createInitialState({ now: NOW });
    const first = createRecordFromTab(tab(1, 0), { id: "first", now: NOW });
    const second = createRecordFromTab(tab(2, 1), { id: "second", now: NOW });
    const other = createRecordFromTab(tab(3, 0, { windowId: 2 }), {
      id: "other",
      now: NOW,
    });
    first.keep = true;
    second.fields.notes = "retain";
    state.records.push(first, second, other);

    const next = archiveRemovedTabs(
      state,
      1,
      { isWindowClosing: true, windowId: 1 },
      { now: LATER },
    );

    expect(
      next.records
        .filter(({ status }) => status === "closed")
        .map(({ id }) => id)
        .sort(),
    ).toEqual(["first", "second"]);
    expect(next.records.find(({ id }) => id === "other")?.status).toBe(
      "active",
    );
  });

  it("archives one retained tab without disturbing its group peers", () => {
    const state = createInitialState({ now: NOW });
    const removed = createRecordFromTab(tab(1, 0, { groupId: 8 }), {
      id: "removed",
      now: NOW,
    });
    removed.keep = true;
    state.records.push(
      removed,
      createRecordFromTab(tab(2, 1, { groupId: 8 }), {
        id: "peer",
        now: NOW,
      }),
    );

    const next = archiveRemovedTabs(
      state,
      1,
      { isWindowClosing: false, windowId: 1 },
      { now: LATER },
    );

    expect(next.records.find(({ id }) => id === "removed")?.status).toBe(
      "closed",
    );
    expect(next.records.find(({ id }) => id === "peer")?.status).toBe("active");
  });

  it("clones archived records without passing Array.map indexes as clone options", () => {
    const state = createInitialState({ now: NOW });
    state.records.push({
      ...createRecordFromTab(tab(1, 0), { id: "archived", now: NOW }),
      status: "closed",
      tabId: null,
      retainedEver: true,
    });
    const nativeClone = globalThis.structuredClone;
    globalThis.structuredClone = (value, options) => {
      if (options !== undefined)
        throw new TypeError("Invalid StructuredSerializeOptions");
      return nativeClone(value);
    };
    try {
      expect(() =>
        synchronizeState(state, [], [], { now: LATER }),
      ).not.toThrow();
    } finally {
      globalThis.structuredClone = nativeClone;
    }
  });

  it("does not trust a reused tab ID after the browser session changes", () => {
    const state = createInitialState({ now: NOW });
    const previous = createRecordFromTab(tab(1, 0), {
      id: "previous-session",
      now: NOW,
      approximateOpenedAt: false,
    });
    previous.snapshot = buildOrderedSnapshots([tab(1, 0)], []).get(1);
    state.records.push(previous);

    const next = synchronizeState(
      state,
      [
        tab(1, 0, {
          title: "Different visit",
          url: "https://unrelated.test/",
        }),
      ],
      [],
      { now: LATER, createId: () => "new-session", trustTabIds: false },
    );

    expect(
      next.records.find(({ id }) => id === "previous-session"),
    ).toMatchObject({
      status: "unmatched",
      tabId: null,
    });
    expect(next.records.find(({ id }) => id === "new-session")).toMatchObject({
      status: "active",
      tabId: 1,
    });
  });
});

describe("toolbar launch behavior", () => {
  it("opens a new standalone tab when Tabnotes is not already open", async () => {
    const browser = {
      runtime: { getURL: vi.fn(() => "chrome-extension://id/sidepanel.html") },
      tabs: { query: vi.fn().mockResolvedValue([]), create: vi.fn() },
      windows: { update: vi.fn() },
    };

    await openStandaloneTab(browser);

    expect(browser.tabs.create).toHaveBeenCalledWith({
      url: "chrome-extension://id/sidepanel.html",
    });
  });

  it("focuses an existing standalone Tabnotes tab", async () => {
    const browser = {
      runtime: { getURL: vi.fn(() => "chrome-extension://id/sidepanel.html") },
      tabs: {
        query: vi.fn().mockResolvedValue([{ id: 7, windowId: 3 }]),
        create: vi.fn(),
        update: vi.fn(),
      },
      windows: { update: vi.fn() },
    };

    await openStandaloneTab(browser);

    expect(browser.windows.update).toHaveBeenCalledWith(3, { focused: true });
    expect(browser.tabs.update).toHaveBeenCalledWith(7, { active: true });
    expect(browser.tabs.create).not.toHaveBeenCalled();
  });

  it("enables browser-managed side-panel clicks only in side-panel mode", async () => {
    const browser = { sidePanel: { setPanelBehavior: vi.fn() } };

    await applyLaunchMode(browser, "side-panel");
    await applyLaunchMode(browser, "tab");

    expect(browser.sidePanel.setPanelBehavior.mock.calls).toEqual([
      [{ openPanelOnActionClick: true }],
      [{ openPanelOnActionClick: false }],
    ]);
  });
});
