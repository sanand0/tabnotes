// @ts-check

import { dispatchAction } from "./src/actions.js";
import {
  loadLiveTsvHandle,
  loadState,
  saveLiveTsvHandle,
  saveState,
} from "./src/db.js";
import { createSerializedWriter } from "./src/file-writer.js";
import {
  FIELD_TYPES,
  closeRecord,
  captureOpenedFrom,
  createField,
  createRecordFromTab,
  deleteField,
  deleteRecords,
  duplicateRecord,
  hasUserData,
  markRecordViewed,
  migrateState,
  reopenRecord,
  updateRecordFromTab,
} from "./src/model.js";
import { reconcileRestoredTabs, reconcileStartup } from "./src/reconcile.js";
import {
  matchNativeRestoreRecord,
  matchRecentlyClosedSession,
  restoreSingleTabSession,
} from "./src/session-continuity.js";
import { buildTsv, exportJson, importJson } from "./src/serialization.js";

const browser = globalThis.chrome;
const now = () => new Date().toISOString();
let statePromise;
let mutationQueue = Promise.resolve();
let refreshTimer;
let sessionTokenPromise;
let lastSessionChangedAt = null;
let crashRecoveryUntil = 0;
const nativeRestoreTimers = new Map();

export function createViewedThrottle(markViewed, delay = 5_000) {
  let timer;
  const cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  return {
    cancel,
    schedule(tabId) {
      cancel();
      timer = setTimeout(() => {
        timer = undefined;
        markViewed(tabId);
      }, delay);
    },
  };
}

/** Build restart-matching metadata from the browser's authoritative order. */
export function buildOrderedSnapshots(tabs, groups) {
  const tabById = new Map(tabs.map((tab) => [tab.id, tab]));
  const groupById = new Map(groups.map((group) => [group.id, group]));
  const byWindow = Map.groupBy
    ? Map.groupBy(tabs, (tab) => tab.windowId)
    : tabs.reduce(
        (map, tab) =>
          map.set(tab.windowId, [...(map.get(tab.windowId) ?? []), tab]),
        new Map(),
      );
  const snapshots = new Map();
  for (const windowTabs of byWindow.values()) {
    windowTabs.sort((a, b) => a.index - b.index);
    windowTabs.forEach((tab, index) => {
      const group = groupById.get(tab.groupId);
      snapshots.set(tab.id, {
        url: tab.url ?? tab.pendingUrl ?? "",
        title: tab.title ?? "",
        windowId: tab.windowId,
        index: tab.index,
        groupId: tab.groupId ?? -1,
        groupName: group?.title ?? "",
        groupColor: group?.color ?? "",
        pinned: Boolean(tab.pinned),
        openerUrl: tabById.get(tab.openerTabId)?.url,
        previousUrl: windowTabs[index - 1]?.url,
        nextUrl: windowTabs[index + 1]?.url,
      });
    });
  }
  return snapshots;
}

/** Reconcile exact live associations first, then conservatively recover unknown tabs. */
export function synchronizeState(
  state,
  tabs,
  groups,
  {
    now: timestamp = now(),
    createId = () => crypto.randomUUID(),
    trustTabIds = true,
  } = {},
) {
  const snapshots = buildOrderedSnapshots(tabs, groups);
  const tabIds = new Set(tabs.map(({ id }) => id));
  const exactIds = new Set(
    (trustTabIds ? state.records : [])
      .filter(({ status, tabId }) => status === "active" && tabIds.has(tabId))
      .map(({ tabId }) => tabId),
  );
  const exactRecords = state.records
    .filter(({ status, tabId }) => status === "active" && exactIds.has(tabId))
    .map((record) => {
      const tab = tabs.find(({ id }) => id === record.tabId);
      const snapshot = snapshots.get(record.tabId);
      const updated = updateRecordFromTab(record, tab, { now: timestamp });
      updated.snapshot = snapshot;
      Object.assign(updated.lastKnown, {
        groupName: snapshot?.groupName,
        groupColor: snapshot?.groupColor,
      });
      return updated;
    });
  const archived = state.records
    .filter(({ status }) => status !== "active")
    .map((record) => structuredClone(record));
  const missing = state.records.filter(
    ({ status, tabId }) => status === "active" && !exactIds.has(tabId),
  );
  const unknownTabs = tabs.filter(({ id }) => !exactIds.has(id));
  // Window/group IDs and even positions are browser-session-local. On a true
  // restart, require an ordered-neighbour or opener signal in addition to page
  // identity instead of accepting a reused tab ID or coincidental structure.
  const matchingSnapshots = trustTabIds
    ? snapshots
    : new Map(
        [...snapshots].map(([id, snapshot]) => [
          id,
          {
            url: snapshot.url,
            title: snapshot.title,
            openerUrl: snapshot.openerUrl,
            previousUrl: snapshot.previousUrl,
            nextUrl: snapshot.nextUrl,
          },
        ]),
      );
  const recovered = reconcileStartup(missing, unknownTabs, {
    now: timestamp,
    snapshots: matchingSnapshots,
    createId,
  });
  for (const record of recovered.records) {
    if (record.status !== "active") continue;
    record.snapshot = snapshots.get(record.tabId);
    Object.assign(record.lastKnown, {
      groupName: record.snapshot?.groupName,
      groupColor: record.snapshot?.groupColor,
    });
  }
  return {
    ...structuredClone(state),
    records: [...archived, ...exactRecords, ...recovered.records],
    updatedAt: timestamp,
  };
}

/** Converge close actions even when refresh wins the tab-removal event race. */
export function archiveClosedActionRecords(
  state,
  recordIds,
  { now: timestamp = now() } = {},
) {
  const selected = new Set(recordIds);
  return {
    ...state,
    records: state.records.flatMap((record) => {
      if (!selected.has(record.id) || record.status === "closed")
        return [record];
      const closed = closeRecord(record, { now: timestamp });
      return closed ? [closed] : [];
    }),
    updatedAt: timestamp,
  };
}

/** Apply an authoritative browser tab-removal event before refreshing metadata. */
export function archiveRemovedTabs(
  state,
  tabId,
  removeInfo,
  { now: timestamp = now() } = {},
) {
  return {
    ...state,
    records: state.records.flatMap((record) => {
      if (
        record.status !== "active" ||
        (removeInfo.isWindowClosing
          ? record.lastKnown.windowId !== removeInfo.windowId
          : record.tabId !== tabId)
      )
        return [record];
      const closed = closeRecord(record, { now: timestamp });
      return closed ? [closed] : [];
    }),
    updatedAt: timestamp,
  };
}

export async function openStandaloneTab(browserApi) {
  const url = browserApi.runtime.getURL("sidepanel.html");
  const [existing] = await browserApi.tabs.query({ url });
  if (!existing) return browserApi.tabs.create({ url });
  await browserApi.windows.update(existing.windowId, { focused: true });
  return browserApi.tabs.update(existing.id, { active: true });
}

export const applyLaunchMode = (browserApi, launchMode) =>
  browserApi.sidePanel.setPanelBehavior({
    openPanelOnActionClick: launchMode === "side-panel",
  });

const getState = () => (statePromise ??= loadState());

async function broadcast(state) {
  try {
    await browser.runtime.sendMessage({ type: "STATE_CHANGED", state });
  } catch (error) {
    if (!String(error).includes("Receiving end does not exist"))
      console.error(error);
  }
}

async function persist(state, { writeTsv = true } = {}) {
  statePromise = Promise.resolve(state);
  await saveState(state);
  if (writeTsv && state.settings.liveTsv.fileName)
    void liveWriter.schedule(
      buildTsv(state.records, state.fields, { activeOnly: true }),
    );
  await broadcast(state);
  return state;
}

function mutate(change, options) {
  const operation = mutationQueue
    .catch(() => {})
    .then(async () => persist(await change(await getState()), options));
  mutationQueue = operation;
  return operation;
}

async function writeLiveTsv(content) {
  const handle = await loadLiveTsvHandle();
  if (!handle) throw new Error("Choose a TSV file first");
  const permission = await handle.queryPermission({ mode: "readwrite" });
  if (permission !== "granted")
    throw new DOMException(
      "TSV file permission must be granted from the side panel",
      "NotAllowedError",
    );
  const write = async () => {
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
  };
  if (globalThis.navigator?.locks)
    await navigator.locks.request("tabnotes-live-tsv", write);
  else await write();
  await mutate(
    (state) => {
      state.settings.liveTsv = {
        ...state.settings.liveTsv,
        permission,
        lastWriteAt: now(),
        error: "",
      };
      return state;
    },
    { writeTsv: false },
  );
}

const liveWriter = createSerializedWriter(writeLiveTsv, {
  onError: (error) =>
    void mutate(
      (state) => {
        state.settings.liveTsv = {
          ...state.settings.liveTsv,
          error: String(error?.message ?? error),
        };
        return state;
      },
      { writeTsv: false },
    ),
});

async function queryBrowser() {
  const [tabs, groups] = await Promise.all([
    browser.tabs.query({}),
    browser.tabGroups.query({}),
  ]);
  return { tabs, groups };
}

async function getSessionToken() {
  sessionTokenPromise ??= (async () => {
    const stored = await browser.storage.session.get("sessionToken");
    if (stored.sessionToken) return stored.sessionToken;
    const sessionToken = crypto.randomUUID();
    await browser.storage.session.set({ sessionToken });
    return sessionToken;
  })();
  return sessionTokenPromise;
}

async function refresh() {
  const [{ tabs, groups }, sessionToken] = await Promise.all([
    queryBrowser(),
    getSessionToken(),
  ]);
  await mutate((state) => {
    const sessionChanged = state.sessionToken !== sessionToken;
    const next = synchronizeState(state, tabs, groups, {
      trustTabIds: !sessionChanged,
    });
    if (sessionChanged) crashRecoveryUntil = Date.now() + 60_000;
    if (Date.now() <= crashRecoveryUntil) {
      const recovered = reconcileRestoredTabs(next.records, tabs, {
        snapshots: buildOrderedSnapshots(tabs, groups),
      });
      next.records = recovered.records;
    }
    next.sessionToken = sessionToken;
    return next;
  });
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => void refresh().catch(console.error), 150);
}

async function associate(recordId, tabId) {
  const tab = await browser.tabs.get(tabId);
  return mutate((state) => {
    const record = state.records.find(({ id }) => id === recordId);
    if (!record) throw new Error(`Unknown record: ${recordId}`);
    const temporary = state.records.find(
      (item) =>
        item.status === "active" &&
        item.tabId === tabId &&
        item.id !== recordId,
    );
    if (
      temporary &&
      (hasUserData(temporary) || temporary.keep || temporary.retainedEver)
    )
      throw new Error("Attach conflict: active record is durable");
    state.records = state.records.filter(({ id }) => id !== temporary?.id);
    state.records[state.records.findIndex(({ id }) => id === recordId)] =
      reopenRecord(record, tab, { replacing: temporary });
    state.updatedAt = now();
    return state;
  });
}

async function markViewed(tabId, timestamp = now()) {
  await mutate((state) => {
    const index = state.records.findIndex(
      ({ status, tabId: current }) => status === "active" && current === tabId,
    );
    if (index >= 0)
      state.records[index] = markRecordViewed(state.records[index], timestamp);
    return state;
  });
}

const viewedThrottle = createViewedThrottle(
  (tabId) => void markViewed(tabId).catch(console.error),
);

async function saveOpenedFrom(targetTabId, source, method, timestamp) {
  if (!source) return;
  let observed = null;
  try {
    observed = await browser.tabs.get(targetTabId);
  } catch {
    return;
  }
  await mutate((state) => {
    let index = state.records.findIndex(
      ({ status, tabId }) => status === "active" && tabId === targetTabId,
    );
    if (index < 0) {
      state.records.push(
        createRecordFromTab(observed, { approximateOpenedAt: false }),
      );
      index = state.records.length - 1;
    }
    if (index >= 0)
      state.records[index] = captureOpenedFrom(
        state.records[index],
        source,
        method,
        timestamp,
      );
    return state;
  });
}

async function associateRecentlyClosed(recordId) {
  const state = await getState();
  const record = state.records.find(
    ({ id, status }) => id === recordId && status === "closed",
  );
  if (!record || record.sessionId) return;
  const sessions = await browser.sessions.getRecentlyClosed({ maxResults: 10 });
  const sessionId = matchRecentlyClosedSession(record, sessions, {
    now: now(),
  });
  if (!sessionId) return;
  await mutate((state) => {
    const current = state.records.find(
      ({ id, status }) => id === recordId && status === "closed",
    );
    if (current && !current.sessionId) {
      current.sessionId = sessionId;
      current.updatedAt = now();
    }
    return state;
  });
}

async function tryNativeRestore(tabId) {
  const [{ tabs, groups }, state] = await Promise.all([
    queryBrowser(),
    getState(),
  ]);
  const tab = tabs.find(({ id }) => id === tabId);
  const temporary = state.records.find(
    ({ status, tabId: current }) => status === "active" && current === tabId,
  );
  if (
    !tab ||
    !temporary ||
    temporary.retainedEver ||
    temporary.keep ||
    hasUserData(temporary) ||
    Date.now() - Date.parse(temporary.openedAt) > 10_000
  )
    return;
  const record = matchNativeRestoreRecord(state.records, tab, {
    now: now(),
    sessionChangedAt: lastSessionChangedAt,
    snapshot: buildOrderedSnapshots(tabs, groups).get(tabId),
  });
  if (record) await associate(record.id, tabId);
}

function scheduleNativeRestore(tabId) {
  clearTimeout(nativeRestoreTimers.get(tabId));
  nativeRestoreTimers.set(
    tabId,
    setTimeout(() => {
      nativeRestoreTimers.delete(tabId);
      void tryNativeRestore(tabId).catch(console.error);
    }, 250),
  );
}

async function activateRecord(record, { unassociated = false } = {}) {
  if (record.status === "active" && record.tabId != null) {
    await browser.windows.update(record.lastKnown.windowId, { focused: true });
    await browser.tabs.update(record.tabId, { active: true });
    await markViewed(record.tabId);
    return;
  }
  const active = (await getState()).records.find(
    ({ id, status }) => id === record.id && status === "active",
  );
  if (active?.tabId != null) return activateRecord(active);
  let tab = null;
  if (!unassociated && record.sessionId) {
    try {
      tab = await restoreSingleTabSession(record, browser.sessions);
    } catch {
      // Session IDs are temporary; a stale one falls back to opening the URL.
    }
  }
  tab ??= await browser.tabs.create({
    url: record.lastKnown.url,
    active: true,
  });
  if (!unassociated && tab.id != null) await associate(record.id, tab.id);
  if (tab.id != null) {
    await browser.windows.update(tab.windowId, { focused: true });
    await browser.tabs.update(tab.id, { active: true });
    await markViewed(tab.id);
  }
}

async function createDuplicateRecord(tabId, source) {
  const tab = await browser.tabs.get(tabId);
  await mutate((state) => {
    state.records = state.records.filter(
      (record) =>
        !(record.tabId === tabId && !hasUserData(record) && !record.keep),
    );
    state.records.push(duplicateRecord(source, tab));
    return state;
  });
}

async function runAction(message) {
  const state = await getState();
  const records = state.records.filter(({ id }) =>
    message.recordIds?.includes(id),
  );
  const active = records.filter(
    ({ status, tabId }) => status === "active" && tabId != null,
  );
  const tabIds = active.map(({ tabId }) => tabId);
  const action = message.action;
  if (
    [
      "focus",
      "reload",
      "pin",
      "unpin",
      "mute",
      "unmute",
      "discard",
      "wake",
    ].includes(action)
  ) {
    await dispatchAction(action, active, browser);
  } else if (action === "close") {
    await dispatchAction(action, active, browser);
    await mutate((state) =>
      archiveClosedActionRecords(
        state,
        active.map(({ id }) => id),
        { now: now() },
      ),
    );
  } else if (action === "duplicate") {
    for (const record of active) {
      const tab = await browser.tabs.duplicate(record.tabId);
      if (tab?.id != null) await createDuplicateRecord(tab.id, record);
    }
  } else if (action === "reopen") {
    for (const record of records) await activateRecord(record);
  } else if (action === "move-window") {
    await browser.tabs.move(tabIds, { windowId: message.windowId, index: -1 });
  } else if (action === "move-new-window" && tabIds.length) {
    const window = await browser.windows.create({ tabId: tabIds[0] });
    if (tabIds.length > 1)
      await browser.tabs.move(tabIds.slice(1), {
        windowId: window.id,
        index: -1,
      });
  } else if (action === "group-existing") {
    await browser.tabs.group({ tabIds, groupId: message.groupId });
  } else if (action === "group-new") {
    const groupId = await browser.tabs.group({ tabIds });
    await browser.tabGroups.update(groupId, {
      title: message.title ?? "",
      color: message.color ?? "grey",
    });
  } else if (action === "ungroup") {
    await browser.tabs.ungroup(tabIds);
  } else if (action === "copy-urls") {
    return {
      urls: records.map(({ lastKnown }) => lastKnown.url).filter(Boolean),
    };
  } else if (action === "keep") {
    await mutate((state) => {
      for (const record of state.records)
        if (message.recordIds.includes(record.id)) record.keep = true;
      return state;
    });
  } else if (action === "delete") {
    if (!message.confirmed)
      throw new Error("Permanent deletion requires confirmation");
    await mutate((state) => ({
      ...state,
      records: deleteRecords(state.records, message.recordIds, {
        confirmed: true,
      }),
    }));
  } else if (action === "attach") {
    if (records.length !== 1 || message.tabId == null)
      throw new Error("Attach requires one archived record and one active tab");
    await associate(records[0].id, message.tabId);
  } else if (action === "export") {
    return { tsv: buildTsv(records, state.fields) };
  } else throw new Error(`Unsupported action: ${action}`);
  scheduleRefresh();
  return {};
}

async function handleMessage(message) {
  if (message.type === "RECONCILE_RESTORED_TABS") {
    const { tabs, groups } = await queryBrowser();
    const timestamp = now();
    let summary = {
      matched: 0,
      ambiguous: 0,
      conflicts: 0,
      remainingUnmatched: 0,
    };
    const state = await mutate((state) => {
      const result = reconcileRestoredTabs(state.records, tabs, {
        now: timestamp,
        snapshots: buildOrderedSnapshots(tabs, groups),
        includeClosed: true,
        allowExactUrl: true,
      });
      state.records = result.records;
      state.updatedAt = timestamp;
      summary = {
        matched: result.matches.length,
        ambiguous: result.ambiguous.length,
        conflicts: result.conflicts.length,
        remainingUnmatched: result.records.filter(
          ({ status }) => status === "unmatched",
        ).length,
      };
      return state;
    });
    return { state, ...summary };
  }
  if (message.type === "GET_STATE") {
    const [state, context] = await Promise.all([getState(), queryBrowser()]);
    return {
      state,
      windows: await browser.windows.getAll(),
      groups: context.groups,
    };
  }
  if (message.type === "UPDATE_FIELD")
    return {
      state: await mutate((state) => {
        const record = state.records.find(({ id }) => id === message.recordId);
        if (!record) throw new Error(`Unknown record: ${message.recordId}`);
        if (!state.fields.some(({ id }) => id === message.fieldId))
          throw new Error(`Unknown field: ${message.fieldId}`);
        record.fields[message.fieldId] = message.value;
        record.updatedAt = now();
        state.updatedAt = record.updatedAt;
        return state;
      }),
    };
  if (message.type === "UPDATE_VIEW")
    return {
      state: await mutate(
        (state) => {
          if (message.view)
            state.settings.view = { ...state.settings.view, ...message.view };
          if (message.columns) state.settings.columns = message.columns;
          if (message.theme) state.settings.theme = message.theme;
          return state;
        },
        { writeTsv: false },
      ),
    };
  if (message.type === "UPDATE_SETTINGS") {
    if (!["tab", "side-panel"].includes(message.launchMode))
      throw new Error(`Unsupported launch mode: ${message.launchMode}`);
    const state = await mutate(
      (state) => {
        state.settings.launchMode = message.launchMode;
        return state;
      },
      { writeTsv: false },
    );
    await applyLaunchMode(browser, state.settings.launchMode);
    return { state };
  }
  if (message.type === "SAVE_FIELDS")
    return {
      state: await mutate((state) => {
        if (
          !Array.isArray(message.fields) ||
          message.fields.some(
            ({ id, type }) => !id || !FIELD_TYPES.includes(type),
          )
        )
          throw new Error("Invalid field definitions");
        if (
          new Set(message.fields.map(({ id }) => id)).size !==
            message.fields.length ||
          new Set(message.fields.map((field) => field.machineName ?? field.id))
            .size !== message.fields.length
        )
          throw new Error("Field IDs and TSV column names must be unique");
        state.fields = structuredClone(message.fields);
        return state;
      }),
    };
  if (message.type === "UPDATE_FIELD_DEFINITION")
    return {
      state: await mutate((state) => {
        const field = state.fields.find(({ id }) => id === message.fieldId);
        if (!field) throw new Error(`Unknown field: ${message.fieldId}`);
        const changes = message.changes ?? {};
        if (changes.type && !FIELD_TYPES.includes(changes.type))
          throw new Error(`Unsupported field type: ${changes.type}`);
        for (const key of ["name", "type", "options", "visible"])
          if (key in changes) field[key] = structuredClone(changes[key]);
        field.updatedAt = now();
        state.updatedAt = field.updatedAt;
        return state;
      }),
    };
  if (message.type === "CREATE_FIELD")
    return {
      state: await mutate((state) =>
        createField(state, { ...message.field, now: now() }),
      ),
    };
  if (message.type === "DELETE_FIELD")
    return {
      state: await mutate((state) =>
        deleteField(state, message.fieldId, { confirmed: message.confirmed }),
      ),
    };
  if (message.type === "TITLE_ACTION") {
    const record = (await getState()).records.find(
      ({ id }) => id === message.recordId,
    );
    if (!record) throw new Error(`Unknown record: ${message.recordId}`);
    await activateRecord(record, { unassociated: message.unassociated });
    return {};
  }
  if (message.type === "RUN_ACTION") return runAction(message);
  if (message.type === "CHOOSE_LIVE_TSV") {
    if (message.handle) await saveLiveTsvHandle(message.handle);
    const handle = message.handle ?? (await loadLiveTsvHandle());
    if (!handle) throw new Error("A file handle is required");
    const permission = await handle.queryPermission({
      mode: "readwrite",
    });
    return {
      state: await mutate((state) => {
        state.settings.liveTsv = {
          ...state.settings.liveTsv,
          fileName: message.fileName ?? handle.name,
          permission,
          error: "",
        };
        return state;
      }),
    };
  }
  if (message.type === "WRITE_LIVE_TSV") {
    const state = await getState();
    await liveWriter.schedule(
      buildTsv(state.records, state.fields, { activeOnly: true }),
    );
    return { state };
  }
  if (message.type === "EXPORT_JSON")
    return { content: exportJson(await getState()) };
  if (message.type === "EXPORT_TSV") {
    const state = await getState();
    return { content: buildTsv(state.records, state.fields) };
  }
  if (message.type === "IMPORT_JSON") {
    const { database, conflicts } = importJson(
      await getState(),
      message.content,
    );
    if (conflicts.length) return { conflicts, state: await getState() };
    return { conflicts, state: await mutate(() => migrateState(database)) };
  }
  throw new Error(`Unknown message: ${message.type}`);
}

if (browser?.runtime?.onMessage) {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    void handleMessage(message).then(
      (value) => sendResponse({ ok: true, ...value }),
      (error) =>
        sendResponse({ ok: false, error: String(error?.message ?? error) }),
    );
    return true;
  });
  browser.action.onClicked.addListener(() => {
    void getState()
      .then((state) =>
        state.settings.launchMode === "tab"
          ? openStandaloneTab(browser)
          : undefined,
      )
      .catch(console.error);
  });
  void getState()
    .then((state) => applyLaunchMode(browser, state.settings.launchMode))
    .catch(console.error);
  browser.runtime.onInstalled.addListener(scheduleRefresh);
  browser.runtime.onStartup.addListener(scheduleRefresh);
  for (const event of [
    browser.tabs.onUpdated,
    browser.tabs.onMoved,
    browser.tabs.onAttached,
    browser.tabs.onDetached,
    browser.tabGroups.onCreated,
    browser.tabGroups.onUpdated,
    browser.tabGroups.onMoved,
    browser.windows.onCreated,
  ])
    event.addListener(scheduleRefresh);
  browser.tabs.onActivated.addListener(
    ({ tabId, windowId }) =>
      void browser.windows
        .getLastFocused()
        .then(async (window) => {
          if (window.id === windowId) viewedThrottle.schedule(tabId);
          scheduleRefresh();
        })
        .catch(console.error),
  );
  browser.windows.onFocusChanged.addListener(
    (windowId) =>
      void (async () => {
        if (windowId === browser.windows.WINDOW_ID_NONE)
          viewedThrottle.cancel();
        else {
          const [tab] = await browser.tabs.query({ windowId, active: true });
          if (tab?.id != null) viewedThrottle.schedule(tab.id);
        }
        scheduleRefresh();
      })().catch(console.error),
  );
  browser.tabs.onReplaced.addListener(
    (addedTabId, removedTabId) =>
      void (async () => {
        const tab = await browser.tabs.get(addedTabId);
        await mutate((state) => {
          const record = state.records.find(
            ({ status, tabId }) =>
              status === "active" && tabId === removedTabId,
          );
          if (record) Object.assign(record, updateRecordFromTab(record, tab));
          return state;
        });
        scheduleRefresh();
      })().catch(console.error),
  );
  browser.tabs.onCreated.addListener(
    (tab) =>
      void (async () => {
        const source = tab.openerTabId
          ? structuredClone(
              (await getState()).records.find(
                ({ status, tabId }) =>
                  status === "active" && tabId === tab.openerTabId,
              ),
            )
          : null;
        await mutate((state) => {
          if (
            state.records.some(
              ({ tabId, status }) => status === "active" && tabId === tab.id,
            )
          )
            return state;
          state.records.push(
            createRecordFromTab(tab, { approximateOpenedAt: false }),
          );
          return state;
        });
        if (source && tab.id != null)
          setTimeout(
            () =>
              void saveOpenedFrom(tab.id, source, "opener-tab", now()).catch(
                console.error,
              ),
            75,
          );
        if (tab.id != null) scheduleNativeRestore(tab.id);
        scheduleRefresh();
      })().catch(console.error),
  );
  browser.tabs.onRemoved.addListener((tabId, removeInfo) => {
    clearTimeout(refreshTimer);
    void (async () => {
      let retainedId = null;
      await mutate((state) => {
        const record = state.records.find(
          ({ tabId: current, status }) =>
            status === "active" && current === tabId,
        );
        const next = archiveRemovedTabs(state, tabId, removeInfo);
        if (
          record &&
          next.records.some(
            ({ id, status }) => id === record.id && status === "closed",
          )
        )
          retainedId = record.id;
        return next;
      });
      if (retainedId) {
        setTimeout(
          () => void associateRecentlyClosed(retainedId).catch(console.error),
          200,
        );
        setTimeout(
          () => void associateRecentlyClosed(retainedId).catch(console.error),
          900,
        );
      }
      scheduleRefresh();
    })().catch(console.error);
  });
  browser.webNavigation.onCreatedNavigationTarget.addListener(
    (details) =>
      void (async () => {
        const state = await getState();
        const source = state.records.find(
          ({ status, tabId }) =>
            status === "active" && tabId === details.sourceTabId,
        );
        if (!source) return;
        await saveOpenedFrom(
          details.tabId,
          structuredClone(source),
          "navigation-target",
          new Date(details.timeStamp).toISOString(),
        );
      })().catch(console.error),
  );
  browser.sessions.onChanged.addListener(() => {
    lastSessionChangedAt = now();
    void browser.tabs
      .query({})
      .then((tabs) => {
        for (const tab of tabs)
          if (tab.id != null) scheduleNativeRestore(tab.id);
      })
      .catch(console.error);
  });
  scheduleRefresh();
}
