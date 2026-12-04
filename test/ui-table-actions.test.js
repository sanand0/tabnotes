// @ts-check
// @vitest-environment jsdom

import { beforeEach, describe, expect, test, vi } from "vitest";

import { dispatchAction, activateTitle } from "../src/actions.js";
import { mountTable } from "../src/table.js";

const fields = [
  { id: "text", name: "Text", type: "text" },
  { id: "long", name: "Long", type: "longText" },
  { id: "tags", name: "Tags", type: "tags" },
  { id: "number", name: "Number", type: "number" },
  { id: "date", name: "Date", type: "date" },
  { id: "checkbox", name: "Done", type: "checkbox" },
  { id: "select", name: "Priority", type: "select", options: ["low", "high"] },
];

const makeRecord = (id, overrides = {}) => ({
  id,
  status: "active",
  tabId: id === "a" ? 11 : 12,
  openedAt: "2024-01-01T00:00:00.000Z",
  title: `Tab ${id}`,
  url: `https://${id}.test/`,
  windowId: 3,
  fieldValues: {
    text: "",
    long: "",
    tags: [],
    number: null,
    date: "",
    checkbox: false,
    select: "",
  },
  ...overrides,
});

const records = [makeRecord("a"), makeRecord("b")];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  document.body.replaceChildren();
});

describe("generic table editing and stable refresh", () => {
  test("renders a type-aware editable control for every custom field and saves edits immediately", () => {
    const onEdit = vi.fn();
    const host = document.body.appendChild(document.createElement("main"));
    mountTable(host, { records: [records[0]], fields, onEdit });

    const expectedKinds = {
      text: ["INPUT", "text"],
      long: ["TEXTAREA", null],
      tags: ["INPUT", "text"],
      number: ["INPUT", "number"],
      date: ["INPUT", "date"],
      checkbox: ["INPUT", "checkbox"],
      select: ["SELECT", null],
    };
    for (const [fieldId, [tagName, type]] of Object.entries(expectedKinds)) {
      const editor =
        /** @type {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement} */ (
          host.querySelector(
            `[data-record-id="a"] [data-field-id="${fieldId}"] [data-editor]`,
          )
        );
      expect(editor?.tagName).toBe(tagName);
      if (type)
        expect(/** @type {HTMLInputElement} */ (editor).type).toBe(type);
    }

    const long = /** @type {HTMLTextAreaElement} */ (
      host.querySelector('[data-field-id="long"] textarea')
    );
    long.value = "saved now";
    long.dispatchEvent(new InputEvent("input", { bubbles: true }));
    expect(onEdit).toHaveBeenCalledWith("a", "long", "saved now");

    const checkbox = /** @type {HTMLInputElement} */ (
      host.querySelector('[data-field-id="checkbox"] input')
    );
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onEdit).toHaveBeenCalledWith("a", "checkbox", true);
  });

  test("preserves the focused editor node, cursor, selection, and unsaved value during refresh", () => {
    const host = document.body.appendChild(document.createElement("main"));
    const table = mountTable(host, { records, fields, onEdit: vi.fn() });
    const editor = /** @type {HTMLTextAreaElement} */ (
      host.querySelector('[data-record-id="a"] [data-field-id="long"] textarea')
    );
    editor.focus();
    editor.value = "unsaved keystrokes";
    editor.setSelectionRange(3, 10, "forward");

    table.refresh([
      records[0],
      { ...records[1], title: "background event update" },
    ]);

    const after = host.querySelector(
      '[data-record-id="a"] [data-field-id="long"] textarea',
    );
    expect(after).toBe(editor);
    expect(document.activeElement).toBe(editor);
    expect(editor.value).toBe("unsaved keystrokes");
    expect([
      editor.selectionStart,
      editor.selectionEnd,
      editor.selectionDirection,
    ]).toEqual([3, 10, "forward"]);
  });

  test("persists column width, visibility, order, filters, and three-state sorting", async () => {
    const onSettingsChange = vi.fn();
    const host = document.body.appendChild(document.createElement("main"));
    const table = mountTable(host, {
      records,
      fields,
      columnSettings: {
        order: ["title", "long", "tags"],
        hidden: ["url"],
        widths: { title: 360 },
        filters: [{ columnId: "status", operator: "oneOf", value: ["active"] }],
        sort: null,
      },
      onSettingsChange,
    });
    expect(host.querySelector('[data-column-id="url"]')).toBeNull();
    expect(
      host.querySelector('[data-column-id="title"]')?.getAttribute("style"),
    ).toContain("360");
    expect(
      [...host.querySelectorAll("thead [data-column-id]")]
        .slice(0, 4)
        .map((node) => node.getAttribute("data-column-id")),
    ).toEqual(["sleep", "title", "long", "tags"]);

    const titleHeader = /** @type {HTMLElement} */ (
      host.querySelector('[data-column-id="title"]')
    );
    titleHeader.click();
    titleHeader.click();
    titleHeader.click();
    table.setColumnWidth("long", 420);
    table.setColumnVisibility("tags", false);
    table.setColumnOrder(["long", "title"]);
    await tick();

    expect(onSettingsChange.mock.calls.map(([state]) => state.sort)).toEqual(
      expect.arrayContaining([
        { columnId: "title", direction: "asc" },
        { columnId: "title", direction: "desc" },
        null,
      ]),
    );
    expect(onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        widths: expect.objectContaining({ long: 420 }),
        hidden: expect.arrayContaining(["tags"]),
      }),
    );
  });

  test("sleep column shows awake/asleep state for active tabs and toggles it", () => {
    const onAction = vi.fn();
    const host = document.body.appendChild(document.createElement("main"));
    mountTable(host, {
      records: [
        records[0],
        makeRecord("b", { discarded: true }),
        makeRecord("closed", { status: "closed", tabId: null }),
      ],
      fields,
      onAction,
    });
    const toggle = (id) =>
      /** @type {HTMLButtonElement|null} */ (
        host.querySelector(`[data-record-id="${id}"] [data-sleep-toggle]`)
      );
    expect([toggle("a")?.textContent, toggle("a")?.title]).toEqual([
      "🟢",
      "Awake",
    ]);
    expect([toggle("b")?.textContent, toggle("b")?.title]).toEqual([
      "⭕",
      "Asleep",
    ]);
    expect(toggle("closed")).toBeNull();
    toggle("a")?.click();
    expect(onAction).toHaveBeenLastCalledWith("discard", ["a"]);
    toggle("b")?.click();
    expect(onAction).toHaveBeenLastCalledWith("wake", ["b"]);
  });

  test("allows near-collapsed columns and marks archived record statuses with icons", () => {
    const host = document.body.appendChild(document.createElement("main"));
    const table = mountTable(host, {
      records: [
        records[0],
        makeRecord("closed", { status: "closed", tabId: null }),
        makeRecord("unmatched", { status: "unmatched", tabId: null }),
      ],
      fields,
    });
    const before = Number.parseFloat(
      /** @type {HTMLTableElement} */ (host.querySelector("table")).style.width,
    );
    for (const columnId of ["title", "group", "tags"])
      table.setColumnWidth(columnId, 12);
    expect(table.getSettings().widths).toMatchObject({
      title: 12,
      group: 12,
      tags: 12,
    });
    expect(
      host.querySelector('[data-column-id="title"]')?.getAttribute("style"),
    ).toContain("12px");
    expect(
      host.querySelector('col[data-width-for="title"]')?.getAttribute("style"),
    ).toContain("12px");
    expect(
      Number.parseFloat(
        /** @type {HTMLTableElement} */ (host.querySelector("table")).style
          .width,
      ),
    ).toBeLessThan(before);
    expect(
      [...host.querySelectorAll("[data-status-icon]")].map((node) =>
        node.textContent.trim(),
      ),
    ).toEqual(["🔴", "🟡"]);
    expect(
      host.querySelector('[data-record-id="one"] [data-status-icon]'),
    ).toBeNull();
    expect(
      [...host.querySelectorAll("tbody tr[data-status]")].map(
        (row) => row.dataset.status,
      ),
    ).toEqual(["active", "closed", "unmatched"]);
  });

  test("does not sort when a resize drag is released over the header", () => {
    const host = document.body.appendChild(document.createElement("main"));
    const table = mountTable(host, { records, fields });
    const header = /** @type {HTMLElement} */ (
      host.querySelector('th[data-column-id="title"]')
    );
    const handle = /** @type {HTMLElement} */ (
      header.querySelector(".resize-handle")
    );
    handle.dispatchEvent(
      new MouseEvent("pointerdown", { clientX: 280, bubbles: true }),
    );
    document.dispatchEvent(
      new MouseEvent("pointermove", { clientX: 12, bubbles: true }),
    );
    document.dispatchEvent(
      new MouseEvent("pointerup", { clientX: 12, bubbles: true }),
    );
    header.click();
    expect(table.getSettings().sort).toBeNull();
    header.click();
    expect(table.getSettings().sort).toEqual({
      columnId: "title",
      direction: "asc",
    });
  });
});

describe("title, bulk, and context actions", () => {
  test("active title focuses its window and activates its tab without reloading", async () => {
    const browser = {
      windows: { update: vi.fn().mockResolvedValue({}) },
      tabs: {
        update: vi.fn().mockResolvedValue({}),
        create: vi.fn(),
        reload: vi.fn(),
      },
    };
    await activateTitle(records[0], browser, {});
    expect(browser.windows.update).toHaveBeenCalledWith(3, { focused: true });
    expect(browser.tabs.update).toHaveBeenCalledWith(11, { active: true });
    expect(browser.tabs.reload).not.toHaveBeenCalled();
    expect(browser.tabs.create).not.toHaveBeenCalled();
  });

  test("archived title reopens the same durable record unless modified click requests a new tab", async () => {
    const archived = makeRecord("closed", {
      status: "closed",
      tabId: null,
      openedAt: "2020-01-01T00:00:00.000Z",
    });
    const browser = {
      windows: { update: vi.fn() },
      tabs: { update: vi.fn(), create: vi.fn().mockResolvedValue({ id: 99 }) },
    };
    const associate = vi.fn().mockResolvedValue(undefined);
    await activateTitle(archived, browser, {
      associate,
      now: () => "2026-01-01T00:00:00.000Z",
    });
    expect(browser.tabs.create).toHaveBeenCalledWith({
      url: archived.url,
      active: true,
    });
    expect(associate).toHaveBeenCalledWith("closed", 99, {
      lastReopenedAt: "2026-01-01T00:00:00.000Z",
      preserveOpenedAt: true,
    });

    await activateTitle(archived, browser, {
      associate,
      newUnassociated: true,
    });
    expect(browser.tabs.create).toHaveBeenLastCalledWith({
      url: archived.url,
      active: true,
    });
    expect(associate).toHaveBeenCalledTimes(1);
  });

  test("bulk action dispatch receives the selected filtered records", () => {
    const onAction = vi.fn();
    const host = document.body.appendChild(document.createElement("main"));
    const table = mountTable(host, { records, fields, onAction });
    table.setSelection(["a", "b"]);
    /** @type {HTMLButtonElement} */ (
      host.querySelector('[data-bulk-action="close"]')
    ).click();
    expect(onAction).toHaveBeenCalledWith("close", ["a", "b"]);
  });

  test("row context menu targets the whole selection only when the invoked row is selected", () => {
    const onAction = vi.fn();
    const host = document.body.appendChild(document.createElement("main"));
    const table = mountTable(host, {
      records: [...records, makeRecord("c")],
      fields,
      onAction,
    });
    table.setSelection(["a", "b"]);

    const selectedRow = /** @type {HTMLElement} */ (
      host.querySelector('[data-record-id="a"]')
    );
    selectedRow.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }));
    /** @type {HTMLButtonElement} */ (
      host.querySelector('[role="menu"] [data-action="reload"]')
    ).click();
    expect(onAction).toHaveBeenLastCalledWith("reload", ["a", "b"]);

    const unselectedMore = /** @type {HTMLButtonElement} */ (
      host.querySelector('[data-record-id="c"] [data-more]')
    );
    unselectedMore.click();
    /** @type {HTMLButtonElement} */ (
      host.querySelector('[role="menu"] [data-action="reload"]')
    ).click();
    expect(onAction).toHaveBeenLastCalledWith("reload", ["c"]);
  });

  test("keyboard context-menu invocation exposes the same applicable actions", () => {
    const host = document.body.appendChild(document.createElement("main"));
    mountTable(host, { records, fields, onAction: vi.fn() });
    const row = /** @type {HTMLElement} */ (
      host.querySelector('[data-record-id="a"]')
    );
    row.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "F10",
        shiftKey: true,
        bubbles: true,
      }),
    );
    expect(
      host.querySelector('[role="menu"] [data-action="close"]'),
    ).not.toBeNull();
  });

  test("dispatchAction maps safe browser actions without conflating records", async () => {
    const browser = {
      tabs: {
        update: vi.fn().mockResolvedValue({}),
        reload: vi.fn().mockResolvedValue({}),
        duplicate: vi.fn().mockResolvedValue({ id: 88 }),
      },
    };
    const createDuplicateRecord = vi.fn().mockResolvedValue(undefined);
    await dispatchAction("pin", [records[0]], browser, {
      createDuplicateRecord,
    });
    await dispatchAction("mute", [records[0]], browser, {
      createDuplicateRecord,
    });
    await dispatchAction("reload", [records[0]], browser, {
      createDuplicateRecord,
    });
    await dispatchAction("duplicate", [records[0]], browser, {
      createDuplicateRecord,
    });
    expect(browser.tabs.update).toHaveBeenCalledWith(11, { pinned: true });
    expect(browser.tabs.update).toHaveBeenCalledWith(11, { muted: true });
    expect(browser.tabs.reload).toHaveBeenCalledWith(11);
    expect(createDuplicateRecord).toHaveBeenCalledWith(88, {
      emptyCustomFields: true,
      newOpenedAt: true,
    });
    browser.tabs.reload.mockClear();
    await dispatchAction("wake", [records[1]], browser);
    expect(browser.tabs.reload).toHaveBeenCalledWith(12);
  });
});

describe("large durable tables", () => {
  test("windows 5,000 records instead of creating the full DOM", () => {
    const many = Array.from({ length: 5_000 }, (_, index) =>
      makeRecord(`record-${index}`),
    );
    const host = document.body.appendChild(document.createElement("main"));
    const started = performance.now();
    mountTable(host, { records: many, fields: fields.slice(0, 2) });
    const elapsed = performance.now() - started;
    expect(host.querySelectorAll("tbody tr[data-record-id]")).toHaveLength(120);
    expect(host.querySelectorAll("tbody tr[data-spacer]")).toHaveLength(2);
    expect(elapsed).toBeLessThan(2_000);
  });
});
