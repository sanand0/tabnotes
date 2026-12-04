// @ts-check

import { applyFilters, sortRecords } from "./src/query.js";
import { buildTsv, exportJson } from "./src/serialization.js";
import { TABLE_COLUMNS, mountTable } from "./src/table.js";
import { saveLiveTsvHandle } from "./src/db.js";

const byId = (root, id) =>
  /** @type {HTMLElement} */ (root.querySelector(`#${id}`));
const defaultSend = async (message) => {
  const response = await chrome.runtime.sendMessage(message);
  if (response?.ok === false)
    throw new Error(response.error || "Background operation failed");
  return response;
};
const defaultSubscribe = globalThis.chrome?.runtime?.onMessage
  ? (handler) => chrome.runtime.onMessage.addListener(handler)
  : null;
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const fieldId = () => `field_${crypto.randomUUID().replaceAll("-", "")}`;

function saveDownload(content, name, type) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

/** Initialize the panel against an injected message bridge for browser and DOM tests. */
export async function initializeSidePanel(
  root = document,
  {
    send = defaultSend,
    subscribe = defaultSubscribe,
    storeHandle = saveLiveTsvHandle,
  } = {},
) {
  const response = await send({ type: "GET_STATE" });
  let state = response?.state ?? response;
  if (!state?.records || !state?.fields)
    throw new Error("Tabnotes state is unavailable");
  state.settings ??= {};
  state.settings.launchMode ??= "tab";
  state.settings.view ??= {
    search: "",
    status: "all",
    filters: [],
    sort: null,
  };
  state.settings.columns ??= {};
  let selected = [];
  let table;
  const search = /** @type {HTMLInputElement} */ (byId(root, "global-search"));
  const resultCount = byId(root, "result-count");
  const selectedCount = byId(root, "selected-count");
  const toast = byId(root, "toast");
  const bulkAction = /** @type {HTMLSelectElement} */ (
    byId(root, "bulk-action")
  );
  const runBulk = /** @type {HTMLButtonElement} */ (
    byId(root, "run-bulk-action")
  );
  const deleteButton = /** @type {HTMLButtonElement} */ (
    byId(root, "delete-records")
  );

  let toastTimer;
  const notify = (message, error = false) => {
    toast.textContent = message;
    toast.hidden = false;
    toast.classList.toggle("error", error);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 3500);
  };
  const reportError = (error) => {
    console.error(error);
    notify(error instanceof Error ? error.message : String(error), true);
  };
  const post = async (message, { reload = false } = {}) => {
    try {
      const result = await send(message);
      if (reload) {
        const fresh = await send({ type: "GET_STATE" });
        state = fresh?.state ?? fresh;
        renderAll();
      }
      return result;
    } catch (error) {
      reportError(error);
      return null;
    }
  };
  const view = () => state.settings.view;
  const visibleRecords = () => {
    const filters = [...(view().filters ?? [])];
    if (view().status && view().status !== "all")
      filters.push({
        columnId: "status",
        operator: "oneOf",
        value: [view().status],
      });
    return sortRecords(
      applyFilters(state.records, state.fields, {
        globalSearch: view().search,
        filters,
      }),
      state.fields,
      view().sort,
    );
  };
  const updateCounts = (records) => {
    resultCount.textContent = plural(records.length, "result");
    selectedCount.textContent = `${selected.length} selected`;
    selectedCount.hidden = selected.length === 0;
    const none = selected.length === 0;
    bulkAction.disabled = none;
    runBulk.disabled = none || !bulkAction.value;
    deleteButton.disabled = none;
    deleteButton.title = none
      ? "Select records to delete"
      : `Permanently delete ${plural(selected.length, "record")} (Delete key)`;
  };
  const persistView = () =>
    post({
      type: "UPDATE_VIEW",
      view: structuredClone(view()),
      columns: structuredClone(state.settings.columns),
    });
  const refreshQuery = () => {
    const records = visibleRecords();
    selected = selected.filter((id) =>
      records.some((record) => record.id === id),
    );
    table.refresh(records);
    table.setSelection(selected);
    updateCounts(records);
  };

  const runAction = async (action, ids) => {
    if (!ids.length) return notify("Select at least one record");
    const destructive = ["close", "delete"].includes(action);
    const large =
      ids.length >= 10 && ["close", "reopen", "delete"].includes(action);
    if (
      (destructive || large) &&
      !confirm(
        `${action === "delete" ? "Permanently delete" : action} ${plural(ids.length, "record")}?`,
      )
    )
      return;
    const message = {
      type: "RUN_ACTION",
      action,
      recordIds: ids,
      confirmed: destructive || large,
    };
    if (action === "move-window") {
      const windowId = Number(prompt("Destination window ID"));
      if (!Number.isInteger(windowId)) return;
      message.windowId = windowId;
    }
    if (action === "group-existing") {
      const groupId = Number(prompt("Destination group ID"));
      if (!Number.isInteger(groupId)) return;
      message.groupId = groupId;
    }
    if (action === "group-new") {
      const title = prompt("New group name", "");
      if (title === null) return;
      message.title = title;
    }
    if (action === "attach") {
      const tabId = Number(prompt("Active browser tab ID to attach"));
      if (!Number.isInteger(tabId)) return;
      message.tabId = tabId;
    }
    const result = await post(message, {
      reload: !["copy-urls", "export"].includes(action),
    });
    if (action === "copy-urls" && result?.urls) {
      await navigator.clipboard.writeText(result.urls.join("\n"));
      notify(`Copied ${plural(result.urls.length, "URL")}`);
    }
    if (action === "export" && result?.tsv)
      saveDownload(
        result.tsv,
        "tabnotes-selection.tsv",
        "text/tab-separated-values",
      );
  };
  const mount = () => {
    const settings = {
      ...state.settings.columns,
      filters: view().filters ?? [],
      sort: view().sort ?? null,
    };
    table = mountTable(byId(root, "table-host"), {
      records: visibleRecords(),
      fields: state.fields,
      columnSettings: settings,
      onEdit(recordId, customFieldId, value) {
        const record = state.records.find(({ id }) => id === recordId);
        if (record) {
          record.fields ??= {};
          record.fields[customFieldId] = value;
        }
        post({ type: "UPDATE_FIELD", recordId, fieldId: customFieldId, value });
      },
      onTitleAction(record, options) {
        post(
          {
            type: "TITLE_ACTION",
            recordId: record.id,
            unassociated: options.newUnassociated,
          },
          { reload: true },
        );
      },
      onAction: runAction,
      onSelectionChange(ids) {
        selected = ids;
        updateCounts(visibleRecords());
      },
      onSettingsChange(settingsUpdate) {
        state.settings.columns = {
          order: settingsUpdate.order,
          hidden: settingsUpdate.hidden,
          widths: settingsUpdate.widths,
        };
        view().filters = settingsUpdate.filters;
        view().sort = settingsUpdate.sort;
        persistView();
        refreshQuery();
        renderColumns();
      },
    });
    table.setSelection(selected);
    updateCounts(visibleRecords());
  };

  search.value = view().search ?? "";
  search.addEventListener("input", () => {
    view().search = search.value;
    persistView();
    refreshQuery();
  });
  for (const button of root.querySelectorAll("[data-status]")) {
    button.setAttribute(
      "aria-pressed",
      String(button.getAttribute("data-status") === view().status),
    );
    button.addEventListener("click", () => {
      view().status = button.getAttribute("data-status");
      root
        .querySelectorAll("[data-status]")
        .forEach((item) =>
          item.setAttribute("aria-pressed", String(item === button)),
        );
      persistView();
      refreshQuery();
    });
  }
  search.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !search.value) return;
    event.preventDefault();
    search.value = "";
    search.dispatchEvent(new Event("input"));
  });
  bulkAction.addEventListener("change", () => {
    runBulk.disabled = !selected.length || !bulkAction.value;
  });
  runBulk.addEventListener("click", async () => {
    const action = bulkAction.value;
    if (!action) return;
    await runAction(action, selected);
    bulkAction.value = "";
    updateCounts(visibleRecords());
  });
  deleteButton.addEventListener("click", () => runAction("delete", selected));
  const editing = (target) =>
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["TEXTAREA", "SELECT"].includes(target.tagName) ||
      (target instanceof HTMLInputElement &&
        !["checkbox", "radio", "button"].includes(target.type)));
  root.addEventListener("keydown", (event) => {
    const keyEvent = /** @type {KeyboardEvent} */ (event);
    if (keyEvent.ctrlKey || keyEvent.metaKey || keyEvent.altKey) return;
    if (editing(keyEvent.target) || root.querySelector("dialog[open]")) return;
    if (keyEvent.key === "/") {
      keyEvent.preventDefault();
      search.focus();
      search.select();
    } else if (keyEvent.key === "Delete" && selected.length) {
      keyEvent.preventDefault();
      runAction("delete", selected);
    }
  });

  const settingsDialog = /** @type {HTMLDialogElement} */ (
    byId(root, "settings-dialog")
  );
  byId(root, "settings-button").addEventListener("click", () =>
    typeof settingsDialog.showModal === "function"
      ? settingsDialog.showModal()
      : settingsDialog.setAttribute("open", ""),
  );
  const theme = /** @type {HTMLSelectElement} */ (byId(root, "theme-select"));
  theme.value = state.settings.theme ?? "system";
  const applyTheme = () => {
    document.documentElement.dataset.theme =
      theme.value === "system" ? "" : theme.value;
  };
  applyTheme();
  theme.addEventListener("change", () => {
    state.settings.theme = theme.value;
    applyTheme();
    post({ type: "UPDATE_VIEW", theme: theme.value });
  });
  const launchMode = /** @type {HTMLSelectElement} */ (
    byId(root, "launch-mode")
  );
  launchMode.value = state.settings.launchMode;
  launchMode.addEventListener("change", () => {
    state.settings.launchMode = launchMode.value;
    post({ type: "UPDATE_SETTINGS", launchMode: launchMode.value });
  });

  const renderFields = () => {
    const list = byId(root, "field-list");
    list.replaceChildren();
    for (const field of state.fields) {
      const row = document.createElement("div");
      row.className = "settings-item";
      row.dataset.fieldId = field.id;
      const name = document.createElement("input");
      name.type = "text";
      name.value = field.name;
      name.setAttribute("aria-label", `Rename ${field.name}`);
      name.addEventListener("change", () =>
        post(
          {
            type: "UPDATE_FIELD_DEFINITION",
            fieldId: field.id,
            changes: { name: name.value },
          },
          { reload: true },
        ),
      );
      const type = document.createElement("select");
      type.setAttribute("aria-label", `Type for ${field.name}`);
      for (const value of [
        "text",
        "longtext",
        "tags",
        "number",
        "date",
        "checkbox",
        "select",
      ])
        type.append(
          new Option(value === "longtext" ? "Long text" : value, value),
        );
      type.value = field.type;
      const options = document.createElement("input");
      options.type = "text";
      options.placeholder = "Options";
      options.value = (field.options ?? []).join(", ");
      options.hidden = field.type !== "select";
      options.setAttribute("aria-label", `Options for ${field.name}`);
      const visibleLabel = document.createElement("label");
      visibleLabel.title = "Show this field as a table column";
      const visible = document.createElement("input");
      visible.type = "checkbox";
      visible.checked = field.visible !== false;
      visible.setAttribute("aria-label", `Show ${field.name}`);
      visible.addEventListener("change", () =>
        post(
          {
            type: "UPDATE_FIELD_DEFINITION",
            fieldId: field.id,
            changes: { visible: visible.checked },
          },
          { reload: true },
        ),
      );
      visibleLabel.append(visible, " Show");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "quiet";
      remove.textContent = "Delete";
      remove.addEventListener("click", () => {
        if (
          confirm(
            `Delete “${field.name}” and every stored value? This cannot be undone.`,
          )
        )
          post(
            { type: "DELETE_FIELD", fieldId: field.id, confirmed: true },
            { reload: true },
          );
      });
      type.addEventListener("change", () => {
        options.hidden = type.value !== "select";
        post(
          {
            type: "UPDATE_FIELD_DEFINITION",
            fieldId: field.id,
            changes: {
              type: type.value,
              options:
                type.value === "select"
                  ? options.value
                      .split(",")
                      .map((item) => item.trim())
                      .filter(Boolean)
                  : undefined,
            },
          },
          { reload: true },
        );
      });
      options.addEventListener("change", () =>
        post(
          {
            type: "UPDATE_FIELD_DEFINITION",
            fieldId: field.id,
            changes: {
              options: options.value
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean),
            },
          },
          { reload: true },
        ),
      );
      row.append(name, type, options, visibleLabel, remove);
      list.append(row);
    }
  };
  byId(root, "add-field-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = /** @type {HTMLInputElement} */ (byId(root, "new-field-name"));
    const type = /** @type {HTMLSelectElement} */ (
      byId(root, "new-field-type")
    );
    const options = /** @type {HTMLInputElement} */ (
      byId(root, "new-field-options")
    );
    if (!name.value.trim()) return;
    const definition = {
      id: fieldId(),
      name: name.value.trim(),
      type: type.value,
      machineName: name.value
        .trim()
        .replace(/[^a-z0-9]+/gi, "_")
        .replace(/^_|_$/g, "")
        .toLowerCase(),
      visible: true,
      options:
        type.value === "select"
          ? options.value
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean)
          : undefined,
    };
    post({ type: "CREATE_FIELD", field: definition }, { reload: true });
    name.value = "";
    options.value = "";
  });
  /** Render simple accessible column visibility and ordering controls. */
  function renderColumns() {
    const list = byId(root, "column-list");
    list.replaceChildren();
    const columns = [...TABLE_COLUMNS, ...state.fields];
    const order = [
      ...(table?.getSettings().order ??
        state.settings.columns?.order ??
        columns.map(({ id }) => id)),
      ...columns.map(({ id }) => id),
    ].filter(
      (id, index, all) =>
        all.indexOf(id) === index && columns.some((column) => column.id === id),
    );
    for (const [index, id] of order.entries()) {
      const column = columns.find((item) => item.id === id);
      if (!column) continue;
      const row = document.createElement("div");
      row.className = "settings-item";
      const name = document.createElement("span");
      name.className = "item-name";
      name.textContent = column.name;
      const visibleLabel = document.createElement("label");
      const visible = document.createElement("input");
      visible.type = "checkbox";
      visible.checked = !(state.settings.columns?.hidden ?? []).includes(id);
      visible.setAttribute("aria-label", `Show ${column.name} column`);
      visible.addEventListener("change", () =>
        table.setColumnVisibility(id, visible.checked),
      );
      visibleLabel.append(visible, " Show");
      const up = document.createElement("button");
      up.type = "button";
      up.className = "quiet";
      up.textContent = "↑";
      up.setAttribute("aria-label", `Move ${column.name} left`);
      up.disabled = index === 0;
      up.addEventListener("click", () => {
        [order[index - 1], order[index]] = [order[index], order[index - 1]];
        table.setColumnOrder(order);
      });
      const down = document.createElement("button");
      down.type = "button";
      down.className = "quiet";
      down.textContent = "↓";
      down.setAttribute("aria-label", `Move ${column.name} right`);
      down.disabled = index === order.length - 1;
      down.addEventListener("click", () => {
        [order[index], order[index + 1]] = [order[index + 1], order[index]];
        table.setColumnOrder(order);
      });
      row.append(name, visibleLabel, up, down);
      list.append(row);
    }
  }

  const updateLiveStatus = () => {
    const live = state.settings.liveTsv ?? {};
    byId(root, "live-file-name").textContent =
      live.fileName || "No file selected";
    const status = byId(root, "live-status");
    status.textContent =
      live.error ||
      [
        live.permission && `Permission: ${live.permission}`,
        live.lastWriteAt &&
          `last write ${new Date(live.lastWriteAt).toLocaleString()}`,
      ]
        .filter(Boolean)
        .join(" · ") ||
      "Permission not granted";
    status.classList.toggle("error", Boolean(live.error));
  };
  byId(root, "choose-tsv").addEventListener("click", async () => {
    try {
      if (typeof showSaveFilePicker !== "function")
        throw new Error("File System Access is unavailable in this panel");
      const handle = await showSaveFilePicker({
        suggestedName: "tabnotes-active.tsv",
        types: [
          {
            description: "Tab-separated values",
            accept: { "text/tab-separated-values": [".tsv"] },
          },
        ],
      });
      let permission = await handle.queryPermission({ mode: "readwrite" });
      if (permission !== "granted")
        permission = await handle.requestPermission({ mode: "readwrite" });
      if (permission !== "granted")
        throw new Error("Write permission was not granted");
      await storeHandle(handle);
      await post(
        { type: "CHOOSE_LIVE_TSV", fileName: handle.name },
        { reload: true },
      );
    } catch (error) {
      if (error?.name !== "AbortError") reportError(error);
    }
  });
  byId(root, "write-tsv").addEventListener("click", () =>
    post({ type: "WRITE_LIVE_TSV" }, { reload: true }),
  );
  const reconcileTabs = /** @type {HTMLButtonElement} */ (
    byId(root, "reconcile-tabs")
  );
  reconcileTabs.addEventListener("click", async () => {
    reconcileTabs.disabled = true;
    reconcileTabs.setAttribute("aria-busy", "true");
    try {
      const result = await post(
        { type: "RECONCILE_RESTORED_TABS" },
        { reload: true },
      );
      if (result) {
        const remaining = result.remainingUnmatched ?? 0;
        notify(
          `Recovered ${plural(result.matched ?? 0, "tab")} · ${plural(remaining, "record")} ${remaining === 1 ? "remains" : "remain"} unmatched`,
        );
      }
    } finally {
      reconcileTabs.disabled = false;
      reconcileTabs.removeAttribute("aria-busy");
    }
  });
  byId(root, "export-json").addEventListener("click", async () => {
    const result = await post({ type: "EXPORT_JSON" });
    saveDownload(
      result?.content ?? exportJson(state),
      "tabnotes-backup.json",
      "application/json",
    );
  });
  byId(root, "export-tsv").addEventListener("click", async () => {
    const result = await post({ type: "EXPORT_TSV" });
    saveDownload(
      result?.content ?? buildTsv(state.records, state.fields),
      "tabnotes-records.tsv",
      "text/tab-separated-values",
    );
  });
  byId(root, "import-json").addEventListener("change", async (event) => {
    const input = /** @type {HTMLInputElement} */ (event.currentTarget);
    const file = input.files?.[0];
    if (!file) return;
    const result = await post(
      { type: "IMPORT_JSON", content: await file.text() },
      { reload: true },
    );
    const conflicts = result?.conflicts ?? [];
    notify(
      conflicts.length
        ? `Import paused: ${plural(conflicts.length, "conflict")}; existing data was not changed.`
        : "Import complete",
    );
    input.value = "";
  });

  function renderAll() {
    search.value = view().search ?? "";
    root
      .querySelectorAll("[data-status]")
      .forEach((item) =>
        item.setAttribute(
          "aria-pressed",
          String(item.getAttribute("data-status") === view().status),
        ),
      );
    mount();
    renderFields();
    renderColumns();
    updateLiveStatus();
  }
  renderAll();
  if (subscribe)
    subscribe((message) => {
      if (message?.type !== "STATE_CHANGED") return;
      const next = message.state;
      if (!next) return;
      next.settings ??= {};
      next.settings.view ??= {
        search: "",
        status: "all",
        filters: [],
        sort: null,
      };
      next.settings.columns ??= {};
      const schemaChanged =
        JSON.stringify(state.fields) !== JSON.stringify(next.fields) ||
        JSON.stringify(state.settings.columns) !==
          JSON.stringify(next.settings?.columns);
      state = next;
      if (schemaChanged) renderAll();
      else {
        table.refresh(visibleRecords());
        updateCounts(visibleRecords());
        updateLiveStatus();
      }
    });
  return { refresh: renderAll, getState: () => state };
}

if (globalThis.chrome?.runtime?.id)
  initializeSidePanel().catch((error) => {
    console.error(error);
    const toast = /** @type {HTMLElement|null} */ (
      document.querySelector("#toast")
    );
    if (toast) {
      toast.textContent = error.message;
      toast.hidden = false;
    }
  });
