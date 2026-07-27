// @ts-check

export const CURRENT_SCHEMA_VERSION = 3;
export const FIELD_TYPES = [
  "text",
  "longtext",
  "tags",
  "number",
  "date",
  "checkbox",
  "select",
];

const clone = (value) => structuredClone(value);
const hasValue = (value) =>
  Array.isArray(value)
    ? value.length > 0
    : value !== undefined && value !== null && value !== "" && value !== false;
export const hasUserData = (record) =>
  Object.values(record.fields ?? {}).some(hasValue);

const validIso = (value) =>
  value && Number.isFinite(Date.parse(value)) ? value : null;
const accessedIso = (tab) =>
  Number.isFinite(tab?.lastAccessed)
    ? new Date(tab.lastAccessed).toISOString()
    : null;
const maximumIso = (...values) =>
  values
    .filter(validIso)
    .sort((left, right) => Date.parse(right) - Date.parse(left))[0] ?? null;

const lastKnownFromTab = (tab) => ({
  windowId: tab.windowId,
  index: tab.index,
  groupId: tab.groupId ?? -1,
  openerTabId: tab.openerTabId ?? null,
  title: tab.title ?? "",
  url: tab.url ?? tab.pendingUrl ?? "",
  favIconUrl: tab.favIconUrl ?? "",
  pinned: Boolean(tab.pinned),
  muted: Boolean(tab.mutedInfo?.muted),
  audible: Boolean(tab.audible),
  discarded: Boolean(tab.discarded),
});

export function createRecordFromTab(
  tab,
  {
    id = crypto.randomUUID(),
    now = new Date().toISOString(),
    approximateOpenedAt = true,
  } = {},
) {
  return {
    id,
    status: "active",
    tabId: tab.id ?? null,
    openedAt: now,
    openedAtApproximate: approximateOpenedAt,
    lastActiveAt: accessedIso(tab),
    lastViewedAt: null,
    closedAt: null,
    lastClosedAt: null,
    lastReopenedAt: null,
    reopenCount: 0,
    sessionId: null,
    openedFromRecordId: null,
    openedFromUrl: "",
    openedFromTitle: "",
    openedFromAt: null,
    openedFromMethod: "unknown",
    retainedEver: false,
    keep: false,
    fields: {},
    lastKnown: lastKnownFromTab(tab),
    snapshot: null,
    createdAt: now,
    updatedAt: now,
  };
}

export const findRecordByTabId = (records, tabId) =>
  records.find(
    (record) => record.status === "active" && record.tabId === tabId,
  );

export function updateRecordFromTab(
  record,
  tab,
  { now = new Date().toISOString(), lastActiveAt = undefined } = {},
) {
  return {
    ...record,
    status: "active",
    tabId: tab.id ?? record.tabId,
    lastActiveAt: maximumIso(
      record.lastActiveAt,
      lastActiveAt,
      accessedIso(tab),
    ),
    lastKnown: lastKnownFromTab(tab),
    updatedAt: now,
  };
}

export function markRecordViewed(record, at = new Date().toISOString()) {
  const lastViewedAt = maximumIso(record.lastViewedAt, at);
  if (lastViewedAt === record.lastViewedAt) return record;
  return { ...record, lastViewedAt, updatedAt: at };
}

export function captureOpenedFrom(record, source, method, at) {
  if (record.openedFromMethod && record.openedFromMethod !== "unknown")
    return record;
  if (
    !source ||
    !["navigation-target", "opener-tab", "duplicate"].includes(method)
  )
    return record;
  return {
    ...record,
    openedFromRecordId: source.id,
    openedFromUrl: source.lastKnown?.url ?? source.url ?? "",
    openedFromTitle: source.lastKnown?.title ?? source.title ?? "",
    openedFromAt: at,
    openedFromMethod: method,
    updatedAt: at,
  };
}

export function closeRecord(record, { now = new Date().toISOString() } = {}) {
  const retainedEver = Boolean(
    record.retainedEver || record.keep || hasUserData(record),
  );
  if (!retainedEver) return null;
  return {
    ...record,
    status: "closed",
    tabId: null,
    closedAt: now,
    lastClosedAt: now,
    sessionId: null,
    retainedEver,
    updatedAt: now,
  };
}

export const deleteRecords = (records, ids, { confirmed = false } = {}) =>
  confirmed ? records.filter(({ id }) => !ids.includes(id)) : records;

export function reopenRecord(
  record,
  tab,
  { now = new Date().toISOString(), replacing = null } = {},
) {
  if (record.status === "active" && record.tabId === tab.id)
    return updateRecordFromTab(record, tab, { now });
  if (
    replacing &&
    (hasUserData(replacing) || replacing.keep || replacing.retainedEver)
  )
    throw new Error(
      "Attach conflict: active record contains user data or is retained",
    );
  return {
    ...updateRecordFromTab(record, tab, {
      now,
    }),
    status: "active",
    closedAt: null,
    lastReopenedAt: now,
    reopenCount: Number(record.reopenCount ?? 0) + 1,
    sessionId: null,
    replacedRecordId: replacing?.id,
  };
}

export function duplicateRecord(
  source,
  tab,
  { id = crypto.randomUUID(), now = new Date().toISOString() } = {},
) {
  const duplicate = createRecordFromTab(tab, {
    id,
    now,
    approximateOpenedAt: false,
  });
  duplicate.keep = false;
  duplicate.fields = {};
  return captureOpenedFrom(duplicate, source, "duplicate", now);
}

export function createInitialState({ now = new Date().toISOString() } = {}) {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    fields: [
      {
        id: "notes",
        name: "Notes",
        machineName: "notes",
        type: "longtext",
        visible: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "tags",
        name: "Tags",
        machineName: "tags",
        type: "tags",
        visible: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    records: [],
    settings: {
      theme: "system",
      launchMode: "tab",
      view: { search: "", status: "all", filters: [], sort: null },
      columns: null,
      liveTsv: {
        fileName: "",
        permission: "none",
        lastWriteAt: null,
        error: "",
      },
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function createField(state, definition) {
  if (!FIELD_TYPES.includes(definition.type))
    throw new Error(`Unsupported field type: ${definition.type}`);
  if (state.fields.some(({ id }) => id === definition.id))
    throw new Error(`Field ID already exists: ${definition.id}`);
  const machineName =
    definition.machineName ??
    definition.id.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
  if (
    state.fields.some(
      (field) => (field.machineName ?? field.id) === machineName,
    )
  )
    throw new Error(`TSV column name already exists: ${machineName}`);
  const next = clone(state);
  next.fields.push({
    id: definition.id,
    name: definition.name,
    machineName,
    type: definition.type,
    options:
      definition.type === "select"
        ? [...(definition.options ?? [])]
        : undefined,
    visible: definition.visible ?? true,
    createdAt: definition.now,
    updatedAt: definition.now,
  });
  next.updatedAt = definition.now;
  return next;
}

export function renameField(
  state,
  fieldId,
  name,
  { now = new Date().toISOString() } = {},
) {
  const next = clone(state);
  const field = next.fields.find(({ id }) => id === fieldId);
  if (!field) throw new Error(`Unknown field: ${fieldId}`);
  field.name = name;
  field.updatedAt = now;
  next.updatedAt = now;
  return next;
}

export function deleteField(
  state,
  fieldId,
  { confirmed = false, now = new Date().toISOString() } = {},
) {
  if (!confirmed) return state;
  const next = clone(state);
  next.fields = next.fields.filter(({ id }) => id !== fieldId);
  for (const record of next.records) delete record.fields?.[fieldId];
  if (next.settings?.columns) {
    next.settings.columns.order = next.settings.columns.order?.filter(
      (id) => id !== fieldId,
    );
    next.settings.columns.hidden = next.settings.columns.hidden?.filter(
      (id) => id !== fieldId,
    );
    if (next.settings.columns.widths)
      delete next.settings.columns.widths[fieldId];
  }
  if (next.settings?.view) {
    next.settings.view.filters = (next.settings.view.filters ?? []).filter(
      ({ columnId }) => columnId !== fieldId,
    );
    if (next.settings.view.sort?.columnId === fieldId)
      next.settings.view.sort = null;
  }
  next.updatedAt = now;
  return next;
}

export function migrateState(input, { now = new Date().toISOString() } = {}) {
  if (!input || typeof input !== "object") return createInitialState({ now });
  if (Number(input.schemaVersion ?? 1) > CURRENT_SCHEMA_VERSION)
    throw new Error(`Unsupported newer schema version: ${input.schemaVersion}`);
  const state = clone(input);
  state.fields ??= createInitialState({ now }).fields;
  state.records ??= [];
  state.settings ??= {};
  if (!["tab", "side-panel"].includes(state.settings.launchMode))
    state.settings.launchMode = "tab";
  state.settings.view ??= {
    search: "",
    status: "all",
    filters: [],
    sort: null,
  };
  if (!Array.isArray(state.settings.view.filters))
    state.settings.view.filters = [];
  if (state.settings.columns?.order) {
    const { columns } = state.settings;
    if (!columns.order.includes("lastViewedAt")) {
      const opened = columns.order.indexOf("openedAt");
      columns.order.splice(
        opened >= 0 ? opened + 1 : columns.order.length,
        0,
        "lastViewedAt",
      );
    }
    if (!columns.order.includes("openedFrom")) {
      columns.order.push("openedFrom");
      columns.hidden = [...new Set([...(columns.hidden ?? []), "openedFrom"])];
    }
  }
  for (const record of state.records) {
    record.fields ??= {};
    record.retainedEver ??= Boolean(
      record.retained || record.status !== "active",
    );
    record.keep ??= false;
    record.createdAt ??= record.openedAt ?? now;
    record.updatedAt ??= now;
    record.lastKnown ??= {};
    record.lastActiveAt = maximumIso(record.lastActiveAt);
    record.lastViewedAt ??= null;
    record.lastClosedAt ??= record.closedAt ?? null;
    record.lastReopenedAt ??= null;
    record.reopenCount ??= record.lastReopenedAt ? 1 : 0;
    record.sessionId ??= null;
    record.openedFromRecordId ??= null;
    record.openedFromUrl ??= "";
    record.openedFromTitle ??= "";
    record.openedFromAt ??= null;
    record.openedFromMethod ??= "unknown";
  }
  state.createdAt ??= now;
  state.updatedAt ??= now;
  state.schemaVersion = CURRENT_SCHEMA_VERSION;
  return state;
}
