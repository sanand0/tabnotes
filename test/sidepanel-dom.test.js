// @ts-check
// @vitest-environment jsdom

import { readFile } from "node:fs/promises";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { initializeSidePanel } from "../sidepanel.js";

const state = {
  schemaVersion: 2,
  fields: [
    {
      id: "notes",
      name: "Notes",
      machineName: "notes",
      type: "longtext",
      visible: true,
    },
    {
      id: "tags",
      name: "Tags",
      machineName: "tags",
      type: "tags",
      visible: true,
    },
  ],
  records: [
    {
      id: "one",
      status: "active",
      tabId: 9,
      openedAt: "2024-01-01T00:00:00Z",
      fields: { notes: "", tags: ["work"] },
      lastKnown: {
        title: "Alpha",
        url: "https://a.test",
        windowId: 1,
        index: 0,
        groupName: "Research",
      },
    },
    {
      id: "two",
      status: "closed",
      openedAt: "2023-01-01T00:00:00Z",
      fields: { notes: "Read", tags: [] },
      lastKnown: {
        title: "Beta",
        url: "https://b.test",
        windowId: 1,
        index: 1,
      },
    },
  ],
  settings: {
    theme: "system",
    view: { search: "", status: "all", filters: [], sort: null },
    columns: null,
    liveTsv: { fileName: "", permission: "none", lastWriteAt: null, error: "" },
  },
};

beforeEach(async () => {
  const html = await readFile(`${process.cwd()}/sidepanel.html`, "utf8");
  document.documentElement.innerHTML = new DOMParser().parseFromString(
    html,
    "text/html",
  ).documentElement.innerHTML;
});

describe("side-panel application", () => {
  test("combines search, status, selection actions, and settings in one header", () => {
    const header = document.querySelector("header");
    for (const selector of [
      "#global-search",
      "#status-filters",
      "#bulk-action",
      "#delete-records",
      "#settings-button",
    ])
      expect(header?.querySelector(selector)).not.toBeNull();
    expect(document.querySelector("#clear-filters")).toBeNull();
    expect(
      document.querySelector('#bulk-action option[value="delete"]'),
    ).toBeNull();
    expect(
      document.querySelector("#settings-button")?.getAttribute("aria-label"),
    ).toBe("Settings");
    expect(
      [...document.querySelectorAll("#status-filters button")].map((button) =>
        button.textContent.trim(),
      ),
    ).toEqual(["All", "Active", "🔴 Closed", "🟡 Unmatched"]);
  });

  test("stores a chosen file handle in shared IndexedDB before notifying the worker", async () => {
    const handle = {
      name: "active.tsv",
      queryPermission: vi.fn().mockResolvedValue("granted"),
    };
    vi.stubGlobal("showSaveFilePicker", vi.fn().mockResolvedValue(handle));
    const order = [];
    const storeHandle = vi.fn(async () => order.push("stored"));
    const send = vi.fn(async (message) => {
      if (message.type === "GET_STATE") return structuredClone(state);
      if (message.type === "CHOOSE_LIVE_TSV") {
        order.push("notified");
        expect(message).not.toHaveProperty("handle");
      }
      return {};
    });
    await initializeSidePanel(document, { send, storeHandle });
    /** @type {HTMLButtonElement} */ (
      document.querySelector("#choose-tsv")
    ).click();
    await vi.waitFor(() =>
      expect(send).toHaveBeenCalledWith({
        type: "CHOOSE_LIVE_TSV",
        fileName: "active.tsv",
      }),
    );
    expect(storeHandle).toHaveBeenCalledWith(handle);
    expect(order).toEqual(["stored", "notified"]);
    vi.unstubAllGlobals();
  });

  test("filters globally and by quick status while updating result counts", async () => {
    const send = vi.fn(async ({ type }) =>
      type === "GET_STATE" ? structuredClone(state) : {},
    );
    await initializeSidePanel(document, { send });

    const search = /** @type {HTMLInputElement} */ (
      document.querySelector("#global-search")
    );
    search.value = "beta";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    expect(document.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(document.querySelector("#result-count")?.textContent).toContain("1");

    /** @type {HTMLButtonElement} */ (
      document.querySelector('[data-status="active"]')
    ).click();
    expect(document.querySelectorAll("tbody tr")).toHaveLength(0);
    search.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    /** @type {HTMLButtonElement} */ (
      document.querySelector('[data-status="all"]')
    ).click();
    expect(document.querySelectorAll("tbody tr")).toHaveLength(2);
  });

  test("Delete button removes the selection after confirmation", async () => {
    const send = vi.fn(async ({ type }) =>
      type === "GET_STATE" ? structuredClone(state) : {},
    );
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
    await initializeSidePanel(document, { send });
    const remove = /** @type {HTMLButtonElement} */ (
      document.querySelector("#delete-records")
    );
    expect(remove.disabled).toBe(true);
    /** @type {HTMLInputElement} */ (
      document.querySelector('[data-record-id="two"] [data-select-row]')
    ).click();
    expect(remove.disabled).toBe(false);
    remove.click();
    await vi.waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "RUN_ACTION",
          action: "delete",
          recordIds: ["two"],
          confirmed: true,
        }),
      ),
    );
    vi.unstubAllGlobals();
  });

  test("reconciles restored tabs and reports the result", async () => {
    let finishRecovery;
    const recovery = new Promise((resolve) => {
      finishRecovery = resolve;
    });
    const send = vi.fn(async ({ type }) => {
      if (type === "GET_STATE") return structuredClone(state);
      if (type === "RECONCILE_RESTORED_TABS") return recovery;
      return {};
    });
    await initializeSidePanel(document, { send });

    const button = /** @type {HTMLButtonElement} */ (
      document.querySelector("#reconcile-tabs")
    );
    expect(button.closest("#settings-dialog")).not.toBeNull();
    button.click();
    expect(button.disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    finishRecovery({ matched: 3, remainingUnmatched: 1 });

    await vi.waitFor(() =>
      expect(send).toHaveBeenCalledWith({ type: "RECONCILE_RESTORED_TABS" }),
    );
    await vi.waitFor(() => expect(button.disabled).toBe(false));
    expect(button.hasAttribute("aria-busy")).toBe(false);
    expect(document.querySelector("#toast")?.textContent).toBe(
      "Recovered 3 tabs · 1 record remains unmatched",
    );
  });

  test("defaults toolbar launch to a tab and saves side-panel mode", async () => {
    const send = vi.fn(async ({ type }) =>
      type === "GET_STATE" ? structuredClone(state) : {},
    );
    await initializeSidePanel(document, { send });

    const launchMode = /** @type {HTMLSelectElement} */ (
      document.querySelector("#launch-mode")
    );
    expect(launchMode.value).toBe("tab");
    launchMode.value = "side-panel";
    launchMode.dispatchEvent(new Event("change", { bubbles: true }));

    expect(send).toHaveBeenCalledWith({
      type: "UPDATE_SETTINGS",
      launchMode: "side-panel",
    });
  });

  test("title is the primary action and selection count follows row checkboxes", async () => {
    const send = vi.fn(async ({ type }) =>
      type === "GET_STATE" ? structuredClone(state) : {},
    );
    await initializeSidePanel(document, { send });
    /** @type {HTMLButtonElement} */ (
      document.querySelector('[data-record-id="one"] [data-title-action]')
    ).click();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "TITLE_ACTION", recordId: "one" }),
    );

    const checkbox = /** @type {HTMLInputElement} */ (
      document.querySelector('[data-record-id="one"] [data-select-row]')
    );
    checkbox.click();
    expect(document.querySelector("#selected-count")?.textContent).toContain(
      "1",
    );
  });

  test("adds a generic field from Settings without code changes", async () => {
    const send = vi.fn(async ({ type }) =>
      type === "GET_STATE" ? structuredClone(state) : {},
    );
    await initializeSidePanel(document, { send });
    /** @type {HTMLButtonElement} */ (
      document.querySelector("#settings-button")
    ).click();
    const name = /** @type {HTMLInputElement} */ (
      document.querySelector("#new-field-name")
    );
    name.value = "Priority";
    const type = /** @type {HTMLSelectElement} */ (
      document.querySelector("#new-field-type")
    );
    type.value = "select";
    const options = /** @type {HTMLInputElement} */ (
      document.querySelector("#new-field-options")
    );
    options.value = "Low, High";
    /** @type {HTMLButtonElement} */ (
      document.querySelector("#add-field")
    ).click();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "CREATE_FIELD",
        field: expect.objectContaining({
          name: "Priority",
          type: "select",
          options: ["Low", "High"],
        }),
      }),
    );
  });

  test("background state refresh preserves the focused editor and unsaved selection", async () => {
    let onMessage = () => {};
    const send = vi.fn(async ({ type }) =>
      type === "GET_STATE" ? structuredClone(state) : {},
    );
    await initializeSidePanel(document, {
      send,
      subscribe: (handler) => {
        onMessage = handler;
      },
    });
    const editor = /** @type {HTMLTextAreaElement} */ (
      document.querySelector(
        '[data-record-id="one"] [data-field-id="notes"] textarea',
      )
    );
    editor.focus();
    editor.value = "not yet dispatched";
    editor.setSelectionRange(4, 8);
    const updated = structuredClone(state);
    updated.records[1].lastKnown.title = "Browser event";

    onMessage({ type: "STATE_CHANGED", state: updated });

    const after = document.querySelector(
      '[data-record-id="one"] [data-field-id="notes"] textarea',
    );
    expect(after).toBe(editor);
    expect(document.activeElement).toBe(editor);
    expect([editor.value, editor.selectionStart, editor.selectionEnd]).toEqual([
      "not yet dispatched",
      4,
      8,
    ]);
  });
});
