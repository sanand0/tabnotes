// @ts-check

const systemColumns = [
  { id: "sleep", name: "Sleep", type: "checkbox", width: 72 },
  { id: "title", name: "Title", type: "text", width: 280 },
  {
    id: "status",
    name: "Status",
    type: "select",
    options: ["active", "closed", "unmatched"],
    width: 86,
  },
  { id: "url", name: "URL", type: "text", width: 260 },
  { id: "group", name: "Group", type: "select", width: 110 },
  { id: "openedAt", name: "Opened", type: "date", width: 132 },
  { id: "lastViewedAt", name: "Last viewed", type: "date", width: 132 },
  { id: "lastActiveAt", name: "Last active", type: "date", width: 132 },
  { id: "openedFrom", name: "Opened from", type: "text", width: 180 },
  { id: "closedAt", name: "Closed", type: "date", width: 132 },
  { id: "window", name: "Window", type: "number", width: 76 },
  { id: "index", name: "Index", type: "number", width: 62 },
  { id: "pinned", name: "Pinned", type: "checkbox", width: 66 },
  { id: "muted", name: "Muted", type: "checkbox", width: 66 },
  { id: "hasData", name: "Has data", type: "checkbox", width: 76 },
];
export const TABLE_COLUMNS = systemColumns;

const valueFor = (record, id) => {
  const aliases = {
    title: record.title ?? record.lastKnown?.title,
    url: record.url ?? record.lastKnown?.url,
    group:
      record.group ??
      record.groupName ??
      record.lastKnown?.groupName ??
      (record.lastKnown?.groupId >= 0
        ? `Group ${record.lastKnown.groupId}`
        : ""),
    window: record.windowId ?? record.lastKnown?.windowId,
    index: record.index ?? record.lastKnown?.index,
    pinned: record.pinned ?? record.lastKnown?.pinned,
    muted: record.muted ?? record.lastKnown?.muted,
    discarded: record.discarded ?? record.lastKnown?.discarded,
    sleep:
      record.status === "active"
        ? Boolean(record.discarded ?? record.lastKnown?.discarded)
        : null,
    openedFrom: record.openedFromTitle || record.openedFromUrl || "",
    hasData: Object.values(record.fieldValues ?? record.fields ?? {}).some(
      (value) =>
        Array.isArray(value)
          ? value.length
          : value !== "" &&
            value !== null &&
            value !== undefined &&
            value !== false,
    ),
  };
  return Object.hasOwn(aliases, id)
    ? aliases[id]
    : (record.fieldValues?.[id] ??
        record.fields?.[id] ??
        record[id] ??
        record.lastKnown?.[id] ??
        "");
};

const fieldType = (field) => String(field.type ?? "text").toLowerCase();
const faviconFor = (record) => {
  const pageUrl = valueFor(record, "url");
  if (pageUrl && globalThis.chrome?.runtime?.getURL) {
    const url = new URL(chrome.runtime.getURL("/_favicon/"));
    url.searchParams.set("pageUrl", pageUrl);
    url.searchParams.set("size", "16");
    return url.toString();
  }
  return record.favIconUrl ?? record.lastKnown?.favIconUrl;
};
function editorFor(record, field, onEdit) {
  /** @type {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement} */
  let editor;
  const type = fieldType(field);
  if (type === "longtext") editor = document.createElement("textarea");
  else if (type === "select") {
    editor = document.createElement("select");
    editor.append(
      new Option("", ""),
      ...(field.options ?? []).map((option) => new Option(option, option)),
    );
  } else {
    editor = document.createElement("input");
    editor.type =
      type === "checkbox"
        ? "checkbox"
        : ["number", "date"].includes(type)
          ? type
          : "text";
  }
  editor.dataset.editor = "";
  editor.setAttribute(
    "aria-label",
    `${field.name} for ${valueFor(record, "title") || "tab"}`,
  );
  const value = valueFor(record, field.id);
  if (type === "checkbox")
    /** @type {HTMLInputElement} */ (editor).checked = Boolean(value);
  else
    editor.value = Array.isArray(value)
      ? value.join(", ")
      : String(value ?? "");
  const save = () => {
    /** @type {any} */ let next =
      type === "checkbox"
        ? /** @type {HTMLInputElement} */ (editor).checked
        : editor.value;
    if (type === "number")
      next = editor.value === "" ? null : Number(editor.value);
    if (type === "tags")
      next = editor.value
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);
    onEdit?.(record.id, field.id, next);
  };
  editor.addEventListener(
    type === "checkbox" || type === "select" ? "change" : "input",
    save,
  );
  return editor;
}

const operatorsFor = (field) => {
  const type = fieldType(field);
  if (["number", "date"].includes(type))
    return [
      ["equals", "Equals"],
      [
        type === "date" ? "before" : "below",
        type === "date" ? "Before" : "Below",
      ],
      [
        type === "date" ? "after" : "above",
        type === "date" ? "After" : "Above",
      ],
      ["range", "Range"],
      ["isEmpty", "Is empty"],
      ["isNotEmpty", "Is not empty"],
    ];
  if (type === "checkbox")
    return [
      ["is", "Yes / no"],
      ["isEmpty", "Either"],
    ];
  if (
    ["select", "status", "group"].includes(type) ||
    ["status", "group"].includes(field.id)
  )
    return [
      ["oneOf", "Is one of"],
      ["isEmpty", "Is empty"],
      ["isNotEmpty", "Is not empty"],
    ];
  if (type === "tags")
    return [
      ["containsAny", "Contains any"],
      ["containsAll", "Contains all"],
      ["excludes", "Excludes"],
      ["isEmpty", "Is empty"],
      ["isNotEmpty", "Is not empty"],
    ];
  return [
    ["contains", "Contains"],
    ["doesNotContain", "Does not contain"],
    ["isEmpty", "Is empty"],
    ["isNotEmpty", "Is not empty"],
  ];
};

/**
 * Mount a stable, record-keyed table. Existing editor nodes survive ordinary refreshes.
 * @param {HTMLElement} host
 * @param {{records?:any[], fields?:any[], columnSettings?:any, onEdit?:(recordId:string, fieldId:string, value:any)=>void, onAction?:(action:string, ids:string[])=>void, onTitleAction?:(record:any, options:any)=>void, onSelectionChange?:(ids:string[])=>void, onSettingsChange?:(settings:any)=>void}} options
 */
export function mountTable(
  host,
  {
    records: initialRecords = [],
    fields = [],
    columnSettings = {},
    onEdit,
    onAction,
    onTitleAction,
    onSelectionChange,
    onSettingsChange,
  } = {},
) {
  const WINDOW_THRESHOLD = 300;
  const WINDOW_ROWS = 120;
  const ROW_HEIGHT = 42;
  let records = initialRecords;
  let selected = new Set();
  let menuTargets = [];
  let lastSelectedIndex = null;
  const legacyColumns =
    Array.isArray(columnSettings.order) &&
    !columnSettings.order.includes("openedFrom");
  // Saved layouts predate the Sleep column: place it just before Title.
  const savedOrder =
    Array.isArray(columnSettings.order) &&
    !columnSettings.order.includes("sleep")
      ? columnSettings.order.flatMap((id) =>
          id === "title" ? ["sleep", id] : [id],
        )
      : columnSettings.order;
  let settings = {
    order: savedOrder ?? [
      "sleep",
      "title",
      ...fields.map(({ id }) => id),
      "group",
      "openedAt",
      "lastViewedAt",
      "status",
      "url",
      "lastActiveAt",
      "openedFrom",
      "closedAt",
      "window",
      "index",
      "pinned",
      "muted",
      "hasData",
    ],
    hidden: [
      ...new Set([
        ...(columnSettings.hidden ?? [
          "status",
          "url",
          "lastActiveAt",
          "openedFrom",
          "closedAt",
          "window",
          "index",
          "pinned",
          "muted",
          "hasData",
        ]),
        ...(legacyColumns ? ["openedFrom"] : []),
        ...fields
          .filter(({ visible }) => visible === false)
          .map(({ id }) => id),
      ]),
    ],
    widths: { ...(columnSettings.widths ?? {}) },
    filters: [...(columnSettings.filters ?? [])],
    sort: columnSettings.sort ?? null,
  };
  const toolbar = document.createElement("div");
  toolbar.className = "bulk-bar sr-only";
  const close = document.createElement("button");
  close.type = "button";
  close.dataset.bulkAction = "close";
  close.textContent = "Close";
  close.addEventListener("click", () => onAction?.("close", [...selected]));
  toolbar.append(close);
  const table = document.createElement("table");
  const colgroup = document.createElement("colgroup");
  table.append(colgroup);
  const thead = table.createTHead();
  const tbody = table.createTBody();
  const topSpacer = document.createElement("tr");
  topSpacer.dataset.spacer = "top";
  const bottomSpacer = document.createElement("tr");
  bottomSpacer.dataset.spacer = "bottom";
  let renderedStart = -1;
  const menu = document.createElement("div");
  menu.className = "context-menu";
  menu.role = "menu";
  menu.hidden = true;
  const actions = [
    "focus",
    "reopen",
    "reload",
    "duplicate",
    "pin",
    "unpin",
    "mute",
    "unmute",
    "discard",
    "wake",
    "close",
    "copy-urls",
    "keep",
    "attach",
    "move-window",
    "move-new-window",
    "group-existing",
    "group-new",
    "ungroup",
    "export",
    "delete",
  ];
  for (const action of actions) {
    const button = document.createElement("button");
    button.type = "button";
    button.role = "menuitem";
    button.dataset.action = action;
    button.textContent =
      {
        "copy-urls": "Copy URLs",
        "move-window": "Move to window",
        "move-new-window": "Move to new window",
        "group-existing": "Add to group",
        "group-new": "Create group",
        discard: "Sleep",
        wake: "Wake",
      }[action] ?? action;
    button.addEventListener("click", () => {
      onAction?.(action, menuTargets);
      menu.hidden = true;
    });
    menu.append(button);
  }
  host.replaceChildren(toolbar, table, menu);

  const allColumns = () => [...systemColumns, ...fields];
  const columns = () => {
    const map = new Map(allColumns().map((column) => [column.id, column]));
    return [...settings.order, ...map.keys()]
      .filter(
        (id, index, all) =>
          map.has(id) &&
          all.indexOf(id) === index &&
          !settings.hidden.includes(id),
      )
      .map((id) => map.get(id));
  };
  const widthFor = (column) =>
    settings.widths[column.id] ??
    column.width ??
    (column.id === "notes" ? 320 : column.id === "tags" ? 160 : 120);
  const applyColumnWidths = () => {
    const visible = columns();
    const widths = visible.map(widthFor);
    const makeCol = (width, id = "") => {
      const col = document.createElement("col");
      col.style.width = `${width}px`;
      if (id) col.dataset.widthFor = id;
      return col;
    };
    colgroup.replaceChildren(
      makeCol(34),
      ...visible.map((column, index) => makeCol(widths[index], column.id)),
      makeCol(38),
    );
    table.style.width = `${72 + widths.reduce((sum, width) => sum + width, 0)}px`;
  };
  const changed = () => onSettingsChange?.(structuredClone(settings));
  const notifySelection = () => onSelectionChange?.([...selected]);
  const showMenu = (record, anchor) => {
    menuTargets = selected.has(record.id) ? [...selected] : [record.id];
    const targetRecords = records.filter(({ id }) => menuTargets.includes(id));
    const hasActive = targetRecords.some(
      ({ status, tabId }) => status === "active" && tabId != null,
    );
    const hasArchived = targetRecords.some(({ status }) => status !== "active");
    const activeActions = new Set([
      "focus",
      "reload",
      "duplicate",
      "pin",
      "unpin",
      "mute",
      "unmute",
      "discard",
      "wake",
      "close",
      "move-window",
      "move-new-window",
      "group-existing",
      "group-new",
      "ungroup",
    ]);
    const archivedActions = new Set(["reopen", "attach", "delete"]);
    for (const button of menu.querySelectorAll("button")) {
      const action = /** @type {HTMLElement} */ (button).dataset.action;
      /** @type {HTMLButtonElement} */ (button).hidden = activeActions.has(
        action,
      )
        ? !hasActive
        : archivedActions.has(action)
          ? !hasArchived
          : false;
    }
    menu.hidden = false;
    const rect = anchor?.getBoundingClientRect?.() ?? { left: 8, bottom: 8 };
    menu.style.left = `${Math.min(rect.left, Math.max(8, innerWidth - 165))}px`;
    menu.style.top = `${Math.min(rect.bottom, Math.max(8, innerHeight - menu.offsetHeight - 8))}px`;
    /** @type {HTMLElement|null} */ (menu.querySelector("button"))?.focus();
  };
  document.addEventListener("pointerdown", (event) => {
    if (!menu.hidden && !menu.contains(/** @type {Node} */ (event.target)))
      menu.hidden = true;
  });
  menu.addEventListener("keydown", (event) => {
    const items = [...menu.querySelectorAll("button:not([hidden])")];
    const current = items.indexOf(document.activeElement);
    if (["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      /** @type {HTMLElement|undefined} */ (
        items[
          (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) %
            items.length
        ]
      )?.focus();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      menu.hidden = true;
      /** @type {HTMLElement|null} */ (
        tbody.querySelector(`[data-record-id="${menuTargets[0]}"] [data-more]`)
      )?.focus();
    }
  });

  const selectRecord = (record, checked, shiftKey = false) => {
    const index = records.findIndex(({ id }) => id === record.id);
    if (shiftKey && lastSelectedIndex !== null) {
      const [start, end] = [lastSelectedIndex, index].sort((a, b) => a - b);
      records
        .slice(start, end + 1)
        .forEach(({ id }) =>
          checked ? selected.add(id) : selected.delete(id),
        );
    } else checked ? selected.add(record.id) : selected.delete(record.id);
    lastSelectedIndex = index;
    for (const row of tbody.rows) {
      const selectedNow = selected.has(row.dataset.recordId);
      row.setAttribute("aria-selected", String(selectedNow));
      const input = /** @type {HTMLInputElement|null} */ (
        row.querySelector("[data-select-row]")
      );
      if (input) input.checked = selectedNow;
    }
    notifySelection();
  };
  const displayValue = (record, column) => {
    const value = valueFor(record, column.id);
    if (fieldType(column) === "checkbox") return value ? "Yes" : "No";
    if (
      ["openedAt", "lastViewedAt", "lastActiveAt", "closedAt"].includes(
        column.id,
      ) &&
      value
    )
      return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value));
    return Array.isArray(value) ? value.join(", ") : String(value ?? "");
  };
  const fillSystemCell = (cell, record, column) => {
    cell.replaceChildren();
    if (column.id === "sleep") {
      const asleep = valueFor(record, "sleep");
      if (asleep === null) return;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "sleep-toggle";
      toggle.dataset.sleepToggle = "";
      toggle.dataset.asleep = String(asleep);
      toggle.textContent = asleep ? "⭕" : "🟢";
      toggle.title = asleep ? "Asleep" : "Awake";
      toggle.setAttribute(
        "aria-label",
        `${asleep ? "Asleep" : "Awake"}: ${asleep ? "wake" : "sleep"} ${valueFor(record, "title") || "tab"}`,
      );
      toggle.addEventListener("click", () =>
        onAction?.(asleep ? "wake" : "discard", [record.id]),
      );
      cell.append(toggle);
      return;
    }
    if (column.id === "title") {
      const wrap = document.createElement("div");
      wrap.className = "cell-title";
      const favicon = faviconFor(record);
      if (favicon) {
        const image = document.createElement("img");
        image.className = "favicon";
        image.src = favicon;
        image.alt = "";
        image.referrerPolicy = "no-referrer";
        wrap.append(image);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "title-action";
      button.dataset.titleAction = "";
      button.textContent = displayValue(record, column) || "Untitled tab";
      button.title = record.openedAtApproximate
        ? `${button.textContent}\nFirst seen by Tabnotes`
        : button.textContent;
      button.addEventListener("click", (event) =>
        onTitleAction?.(record, {
          newUnassociated: event.ctrlKey || event.metaKey,
        }),
      );
      if (record.status !== "active") {
        const icon = document.createElement("span");
        icon.className = "status-icon";
        icon.dataset.statusIcon = "";
        icon.setAttribute("role", "img");
        icon.setAttribute("aria-label", record.status);
        icon.textContent = record.status === "unmatched" ? "🟡" : "🔴";
        wrap.append(icon);
      }
      wrap.append(button);
      cell.append(wrap);
      return;
    }
    if (column.id === "group" && displayValue(record, column)) {
      const color = record.groupColor ?? record.lastKnown?.groupColor;
      if (color) {
        const dot = document.createElement("span");
        dot.className = `group-dot group-${color}`;
        dot.setAttribute("aria-hidden", "true");
        cell.append(dot, displayValue(record, column));
        return;
      }
    }
    cell.textContent = displayValue(record, column);
    if (column.id === "openedAt" && record.openedAtApproximate)
      cell.title = "First seen by Tabnotes";
  };
  const makeRow = (record) => {
    const row = document.createElement("tr");
    row.dataset.recordId = record.id;
    row.dataset.status = record.status;
    row.tabIndex = -1;
    row.setAttribute("aria-selected", String(selected.has(record.id)));
    row.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      showMenu(record, row);
    });
    row.addEventListener("keydown", (event) => {
      if (
        (event.shiftKey && event.key === "F10") ||
        event.key === "ContextMenu"
      ) {
        event.preventDefault();
        showMenu(record, row);
      }
    });
    const selectCell = row.insertCell();
    selectCell.className = "select-column";
    const select = document.createElement("input");
    select.type = "checkbox";
    select.dataset.selectRow = "";
    select.checked = selected.has(record.id);
    select.setAttribute("aria-label", `Select ${valueFor(record, "title")}`);
    select.addEventListener("click", (event) =>
      selectRecord(record, select.checked, event.shiftKey),
    );
    selectCell.append(select);
    for (const column of columns()) {
      const cell = row.insertCell();
      cell.dataset.columnId = column.id;
      if (fields.some(({ id }) => id === column.id)) {
        cell.dataset.fieldId = column.id;
        cell.append(editorFor(record, column, onEdit));
      } else fillSystemCell(cell, record, column);
    }
    const moreCell = row.insertCell();
    moreCell.className = "more-column";
    const more = document.createElement("button");
    more.type = "button";
    more.className = "row-more";
    more.dataset.more = "";
    more.setAttribute(
      "aria-label",
      `More actions for ${valueFor(record, "title")}`,
    );
    more.textContent = "•••";
    more.addEventListener("click", () => showMenu(record, more));
    moreCell.append(more);
    return row;
  };

  const showFilter = (header, column) => {
    document
      .querySelectorAll(".column-filter")
      .forEach((node) => node.remove());
    const panel = document.createElement("form");
    panel.className = "column-filter";
    const rect = header.getBoundingClientRect();
    panel.style.left = `${Math.max(6, Math.min(rect.left, innerWidth - 216))}px`;
    panel.style.top = `${rect.bottom + 2}px`;
    const current = settings.filters.find(
      (filter) => filter.columnId === column.id,
    );
    const operatorLabel = document.createElement("label");
    operatorLabel.textContent = "Condition";
    const operator = document.createElement("select");
    operator.dataset.filterOperator = "";
    for (const [value, name] of operatorsFor(column))
      operator.append(new Option(name, value));
    operator.value = current?.operator ?? operator.options[0]?.value;
    operatorLabel.append(operator);
    panel.append(operatorLabel);
    const valueLabel = document.createElement("label");
    valueLabel.textContent = "Value";
    const input = document.createElement("input");
    input.dataset.filterValue = "";
    input.type =
      fieldType(column) === "date"
        ? "date"
        : fieldType(column) === "number"
          ? "number"
          : "text";
    input.value = Array.isArray(current?.value)
      ? current.value.join(", ")
      : String(current?.value ?? "");
    valueLabel.append(input);
    panel.append(valueLabel);
    const buttons = document.createElement("div");
    buttons.className = "filter-actions";
    const clearButton = document.createElement("button");
    clearButton.type = "button";
    clearButton.className = "quiet";
    clearButton.textContent = "Clear";
    clearButton.addEventListener("click", () => {
      settings.filters = settings.filters.filter(
        ({ columnId }) => columnId !== column.id,
      );
      panel.remove();
      renderHeader();
      changed();
    });
    const apply = document.createElement("button");
    apply.type = "submit";
    apply.textContent = "Apply";
    buttons.append(clearButton, apply);
    panel.append(buttons);
    const toggleValue = () => {
      valueLabel.hidden = ["isEmpty", "isNotEmpty"].includes(operator.value);
    };
    operator.addEventListener("change", toggleValue);
    toggleValue();
    panel.addEventListener("submit", (event) => {
      event.preventDefault();
      /** @type {any} */ let value = input.value;
      if (
        ["containsAny", "containsAll", "excludes", "oneOf"].includes(
          operator.value,
        )
      )
        value = input.value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
      if (fieldType(column) === "number" && value !== "") value = Number(value);
      if (fieldType(column) === "checkbox" && operator.value === "is")
        value = !/^no|false|0$/i.test(input.value);
      settings.filters = [
        ...settings.filters.filter(({ columnId }) => columnId !== column.id),
        { columnId: column.id, operator: operator.value, value },
      ];
      panel.remove();
      renderHeader();
      changed();
    });
    document.body.append(panel);
    input.focus();
  };
  const renderHeader = () => {
    applyColumnWidths();
    thead.replaceChildren();
    const row = thead.insertRow();
    const selectHeader = document.createElement("th");
    selectHeader.className = "select-column";
    const selectAll = document.createElement("input");
    selectAll.type = "checkbox";
    selectAll.setAttribute("aria-label", "Select all visible rows");
    selectAll.checked =
      records.length > 0 && records.every(({ id }) => selected.has(id));
    selectAll.addEventListener("change", () => {
      records.forEach(({ id }) =>
        selectAll.checked ? selected.add(id) : selected.delete(id),
      );
      [...tbody.querySelectorAll("[data-select-row]")].forEach((node) => {
        /** @type {HTMLInputElement} */ (node).checked = selectAll.checked;
      });
      [...tbody.rows].forEach((item) =>
        item.setAttribute("aria-selected", String(selectAll.checked)),
      );
      notifySelection();
    });
    selectHeader.append(selectAll);
    row.append(selectHeader);
    for (const column of columns()) {
      const header = document.createElement("th");
      header.scope = "col";
      header.dataset.columnId = column.id;
      const width = widthFor(column);
      header.style.width = `${width}px`;
      header.dataset.narrow = String(width < 48);
      const content = document.createElement("div");
      content.className = "header-content";
      const label = document.createElement("span");
      label.className = "header-label";
      label.textContent = column.name;
      const sortMark = document.createElement("span");
      sortMark.className = "sort-mark";
      sortMark.textContent =
        settings.sort?.columnId === column.id
          ? settings.sort.direction === "asc"
            ? "↑"
            : "↓"
          : "";
      let suppressSortClick = false;
      header.addEventListener("click", (event) => {
        if (suppressSortClick) {
          suppressSortClick = false;
          event.preventDefault();
          return;
        }
        if (
          event.target !== header &&
          event.target !== content &&
          event.target !== label &&
          event.target !== sortMark
        )
          return;
        settings.sort =
          settings.sort?.columnId !== column.id
            ? { columnId: column.id, direction: "asc" }
            : settings.sort.direction === "asc"
              ? { columnId: column.id, direction: "desc" }
              : null;
        for (const mark of thead.querySelectorAll(".sort-mark"))
          mark.textContent = "";
        sortMark.textContent =
          settings.sort?.columnId === column.id
            ? settings.sort.direction === "asc"
              ? "↑"
              : "↓"
            : "";
        changed();
      });
      const filter = document.createElement("button");
      filter.type = "button";
      filter.className = "filter-button";
      filter.textContent = "⌕";
      filter.setAttribute("aria-label", `Filter ${column.name}`);
      filter.dataset.active = String(
        settings.filters.some(({ columnId }) => columnId === column.id),
      );
      filter.addEventListener("click", () => showFilter(header, column));
      content.append(label, sortMark, filter);
      header.append(content);
      const resize = document.createElement("span");
      resize.className = "resize-handle";
      resize.setAttribute("aria-hidden", "true");
      resize.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        const startX = event.clientX;
        const startWidth = header.getBoundingClientRect().width;
        let dragged = false;
        const move = (moveEvent) => {
          if (Math.abs(moveEvent.clientX - startX) > 2) dragged = true;
          const width = Math.max(
            12,
            Math.round(startWidth + moveEvent.clientX - startX),
          );
          header.style.width = `${width}px`;
          header.dataset.narrow = String(width < 48);
          settings.widths[column.id] = width;
          applyColumnWidths();
        };
        const up = () => {
          document.removeEventListener("pointermove", move);
          document.removeEventListener("pointerup", up);
          if (dragged) {
            suppressSortClick = true;
            setTimeout(() => {
              suppressSortClick = false;
            });
          }
          changed();
        };
        document.addEventListener("pointermove", move);
        document.addEventListener("pointerup", up);
      });
      header.append(resize);
      row.append(header);
    }
    const more = document.createElement("th");
    more.className = "more-column";
    const moreLabel = document.createElement("span");
    moreLabel.className = "sr-only";
    moreLabel.textContent = "Row actions";
    more.append(moreLabel);
    row.append(more);
  };
  const setSpacer = (row, height) => {
    let cell = row.cells[0];
    if (!cell) cell = row.insertCell();
    cell.colSpan = columns().length + 2;
    cell.style.height = `${height}px`;
    cell.style.padding = "0";
    cell.style.border = "0";
  };
  const renderRows = (force = false) => {
    const windowed = records.length > WINDOW_THRESHOLD;
    const start = windowed
      ? Math.max(
          0,
          Math.min(
            records.length - WINDOW_ROWS,
            Math.floor(host.scrollTop / ROW_HEIGHT) - 20,
          ),
        )
      : 0;
    if (!force && windowed && start === renderedStart) return;
    renderedStart = start;
    const shown = windowed
      ? records.slice(start, start + WINDOW_ROWS)
      : records;
    const existing = new Map(
      [...tbody.querySelectorAll("tr[data-record-id]")].map((row) => [
        /** @type {HTMLElement} */ (row).dataset.recordId,
        row,
      ]),
    );
    const ordered = [];
    for (const record of shown) {
      let row = existing.get(record.id);
      if (!row) row = makeRow(record);
      else {
        /** @type {HTMLElement} */ (row).dataset.status = record.status;
        for (const column of columns()) {
          if (fields.some(({ id }) => id === column.id)) continue;
          const cell = /** @type {HTMLTableCellElement|null} */ (
            [.../** @type {HTMLTableRowElement} */ (row).cells].find(
              (item) => item.dataset.columnId === column.id,
            )
          );
          if (cell) fillSystemCell(cell, record, column);
        }
      }
      ordered.push(row);
      existing.delete(record.id);
    }
    existing.forEach((row) => row.remove());
    const nodes = windowed ? [topSpacer, ...ordered, bottomSpacer] : ordered;
    if (windowed) {
      setSpacer(topSpacer, start * ROW_HEIGHT);
      setSpacer(
        bottomSpacer,
        Math.max(0, records.length - start - shown.length) * ROW_HEIGHT,
      );
    } else {
      topSpacer.remove();
      bottomSpacer.remove();
    }
    nodes.forEach((row, index) => {
      if (tbody.children[index] !== row)
        tbody.insertBefore(row, tbody.children[index] ?? null);
    });
    while (tbody.children.length > nodes.length)
      tbody.lastElementChild?.remove();
  };
  const rebuildRows = () => {
    tbody.replaceChildren();
    renderedStart = -1;
    renderRows(true);
  };
  const refresh = (nextRecords) => {
    records = nextRecords;
    renderRows(true);
  };
  let scrollFrame;
  host.addEventListener("scroll", () => {
    if (scrollFrame) return;
    const schedule =
      globalThis.requestAnimationFrame ??
      ((callback) => setTimeout(callback, 0));
    scrollFrame = schedule(() => {
      scrollFrame = null;
      renderRows();
    });
  });
  renderHeader();
  refresh(records);
  return {
    refresh,
    setSelection(ids) {
      selected = new Set(ids);
      for (const row of tbody.rows) {
        const chosen = selected.has(row.dataset.recordId);
        row.setAttribute("aria-selected", String(chosen));
        const input = /** @type {HTMLInputElement|null} */ (
          row.querySelector("[data-select-row]")
        );
        if (input) input.checked = chosen;
      }
      notifySelection();
    },
    getSelection: () => [...selected],
    setColumnWidth(id, width) {
      settings.widths[id] = width;
      renderHeader();
      changed();
    },
    setColumnVisibility(id, visible) {
      settings.hidden = visible
        ? settings.hidden.filter((item) => item !== id)
        : [...new Set([...settings.hidden, id])];
      renderHeader();
      rebuildRows();
      changed();
    },
    setColumnOrder(order) {
      settings.order = [
        ...order,
        ...settings.order.filter((id) => !order.includes(id)),
      ];
      renderHeader();
      rebuildRows();
      changed();
    },
    getSettings: () => structuredClone(settings),
  };
}
