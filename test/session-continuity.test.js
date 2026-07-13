// @ts-check

import { describe, expect, it, vi } from "vitest";

import {
  matchNativeRestoreRecord,
  matchRecentlyClosedSession,
  restoreSingleTabSession,
} from "../src/session-continuity.js";

const CLOSED = "2026-07-13T10:00:00.000Z";
const NOW = "2026-07-13T10:00:02.000Z";
const closed = (overrides = {}) => ({
  id: "closed-1",
  status: "closed",
  sessionId: "session-1",
  lastClosedAt: CLOSED,
  lastKnown: {
    url: "https://example.test/article",
    title: "Article",
    windowId: 4,
    index: 2,
    previousUrl: "https://example.test/before",
    nextUrl: "https://example.test/after",
  },
  ...overrides,
});
const restoredTab = (overrides = {}) => ({
  id: 81,
  url: "https://example.test/article",
  title: "Article",
  windowId: 4,
  index: 2,
  ...overrides,
});

describe("single-tab session continuity", () => {
  it("associates a retained close with one recent structurally matching session", () => {
    const result = matchRecentlyClosedSession(
      closed({ sessionId: null }),
      [
        {
          lastModified: Date.parse(CLOSED) / 1000,
          tab: { ...restoredTab(), sessionId: "captured", id: undefined },
        },
      ],
      { now: NOW },
    );
    expect(result).toBe("captured");
  });

  it("prefers Tabnotes-initiated single-tab session restore", async () => {
    const restore = vi.fn().mockResolvedValue({ tab: restoredTab() });
    await expect(
      restoreSingleTabSession(closed(), { restore }),
    ).resolves.toEqual(restoredTab());
    expect(restore).toHaveBeenCalledWith("session-1");
  });

  it("uniquely correlates native Undo Close using session timing, title, URL, and structure", () => {
    expect(
      matchNativeRestoreRecord([closed()], restoredTab(), {
        now: NOW,
        sessionChangedAt: NOW,
        snapshot: {
          previousUrl: "https://example.test/before",
          nextUrl: "https://example.test/after",
        },
      })?.id,
    ).toBe("closed-1");
  });

  it("rejects URL-only and ambiguous identical-URL restoration", () => {
    expect(
      matchNativeRestoreRecord(
        [closed()],
        restoredTab({ title: "A different visit", windowId: 9, index: 0 }),
        { now: NOW, sessionChangedAt: NOW, snapshot: {} },
      ),
    ).toBeNull();
    const identical = closed({
      id: "closed-2",
      sessionId: "session-2",
    });
    expect(
      matchNativeRestoreRecord([closed(), identical], restoredTab(), {
        now: NOW,
        sessionChangedAt: NOW,
        snapshot: {
          previousUrl: "https://example.test/before",
          nextUrl: "https://example.test/after",
        },
      }),
    ).toBeNull();
  });
});
