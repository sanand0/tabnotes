// @ts-check

import {
  createRecordFromTab,
  hasUserData,
  updateRecordFromTab,
} from "./model.js";

// A tabs.onCreated record that vanished before its first authoritative refresh
// carries no user or browser history worth preserving as an unmatched record.
const isProvisional = (record) =>
  record.snapshot == null &&
  record.openedAtApproximate === false &&
  !record.keep &&
  !hasUserData(record) &&
  !record.lastClosedAt &&
  !record.lastReopenedAt;

export function buildSnapshots(tabs, groups = []) {
  const byId = new Map(tabs.map((tab) => [tab.id, tab]));
  const groupById = new Map(groups.map((group) => [group.id, group]));
  const windows = Map.groupBy(tabs, (tab) => tab.windowId);
  const snapshots = new Map();
  for (const windowTabs of windows.values()) {
    windowTabs.sort((a, b) => a.index - b.index);
    windowTabs.forEach((tab, index) => {
      const group = groupById.get(tab.groupId);
      snapshots.set(tab.id, {
        tabId: tab.id,
        url: tab.url ?? tab.pendingUrl ?? "",
        title: tab.title ?? "",
        windowId: tab.windowId,
        index: tab.index,
        groupId: tab.groupId ?? -1,
        groupTitle: group?.title ?? "",
        groupColor: group?.color ?? "",
        pinned: Boolean(tab.pinned),
        openerUrl: byId.get(tab.openerTabId)?.url ?? "",
        previousUrl: windowTabs[index - 1]?.url ?? "",
        nextUrl: windowTabs[index + 1]?.url ?? "",
      });
    });
  }
  return snapshots;
}

function score(candidate, current, { allowExactUrl = false } = {}) {
  const sameUrl = candidate?.url && candidate.url === current?.url;
  const sameTitle = candidate?.title && candidate.title === current?.title;
  const structure = ["previousUrl", "nextUrl", "openerUrl"].filter(
    (key) => candidate?.[key] && candidate[key] === current?.[key],
  ).length;
  const sameNeighbours = ["previousUrl", "nextUrl"].every(
    (key) => candidate?.[key] && candidate[key] === current?.[key],
  );
  if (sameUrl && sameTitle) return 10 + structure;
  if (allowExactUrl && sameUrl) return 1;
  return (sameUrl || sameTitle) && sameNeighbours ? 1 + structure : 0;
}

export function reconcileStartup(
  records,
  tabs,
  {
    now = new Date().toISOString(),
    snapshots = new Map(),
    createId = () => crypto.randomUUID(),
    allowExactUrl = false,
  } = {},
) {
  const provisional = new Set(
    records
      .filter((record) => record.status === "active" && isProvisional(record))
      .map(({ id }) => id),
  );
  const next = records.map((record) =>
    record.status === "active"
      ? {
          ...record,
          status: "unmatched",
          tabId: null,
          retainedEver: true,
          updatedAt: now,
        }
      : structuredClone(record),
  );
  const candidates = records.filter(({ status }) => status === "active");
  const matches = [];
  const ambiguous = [];
  const rejected = [];

  const rankings = new Map(
    tabs.map((tab) => [
      tab.id,
      candidates
        .map((record) => ({
          record,
          score: score(
            record.snapshot ?? record.lastKnown,
            snapshots.get(tab.id) ?? {},
            { allowExactUrl: allowExactUrl && provisional.has(record.id) },
          ),
        }))
        .sort((a, b) => b.score - a.score),
    ]),
  );
  const candidateBestTabs = new Map(
    candidates.map((record) => {
      const scored = tabs.map((tab) => ({
        tab,
        score:
          rankings.get(tab.id).find((item) => item.record.id === record.id)
            ?.score ?? 0,
      }));
      const best = Math.max(0, ...scored.map(({ score }) => score));
      return [
        record.id,
        scored
          .filter((item) => item.score === best && best > 0)
          .map(({ tab }) => tab.id),
      ];
    }),
  );

  for (const tab of tabs) {
    const current = snapshots.get(tab.id) ?? {};
    const ranked = rankings.get(tab.id);
    const best = ranked[0]?.score ?? 0;
    const tied = ranked.filter((item) => item.score === best && best > 0);
    if (
      tied.length === 1 &&
      candidateBestTabs.get(tied[0].record.id)?.length === 1
    ) {
      const index = next.findIndex(({ id }) => id === tied[0].record.id);
      next[index] = updateRecordFromTab(tied[0].record, tab, { now });
      matches.push({
        tabId: tab.id,
        recordId: tied[0].record.id,
        confidence: "high",
      });
      continue;
    }
    if (
      tied.length > 1 ||
      (tied.length === 1 &&
        candidateBestTabs.get(tied[0].record.id)?.length > 1)
    )
      ambiguous.push({
        tabId: tab.id,
        recordIds: tied.map(({ record }) => record.id),
      });
    else {
      const urlMatches = ranked.filter(
        ({ record }) =>
          (record.snapshot?.url ?? record.lastKnown?.url) ===
          (current.url ?? tab.url),
      );
      if (urlMatches.length)
        rejected.push({
          tabId: tab.id,
          recordIds: urlMatches.map(({ record }) => record.id),
        });
    }
    next.push(
      createRecordFromTab(tab, {
        id: createId(),
        now,
        approximateOpenedAt: true,
      }),
    );
  }
  return {
    records: next.filter(
      ({ id, status }) => status !== "unmatched" || !provisional.has(id),
    ),
    matches,
    ambiguous,
    rejected,
  };
}

/** Reattach unmatched durable records after the browser restores tabs later. */
export function reconcileRestoredTabs(
  records,
  tabs,
  {
    now = new Date().toISOString(),
    snapshots = new Map(),
    includeClosed = false,
    allowExactUrl = false,
  } = {},
) {
  const candidateStatuses = new Set([
    "unmatched",
    ...(includeClosed ? ["closed"] : []),
  ]);
  const candidates = records
    .filter(({ status }) => candidateStatuses.has(status))
    .map((record) => ({
      ...structuredClone(record),
      status: "active",
      tabId: null,
      closedAt: null,
    }));
  const recovered = reconcileStartup(candidates, tabs, {
    now,
    snapshots,
    allowExactUrl,
  });
  const recoveredById = new Map(
    recovered.matches.map(({ recordId }) => [
      recordId,
      recovered.records.find(({ id }) => id === recordId),
    ]),
  );
  const matches = [];
  const conflicts = [];
  const recoveredIds = new Set(recovered.records.map(({ id }) => id));
  const remove = new Set(
    candidates.filter(({ id }) => !recoveredIds.has(id)).map(({ id }) => id),
  );
  for (const match of recovered.matches) {
    const active = records.find(
      ({ id, status, tabId }) =>
        id !== match.recordId && status === "active" && tabId === match.tabId,
    );
    if (
      active &&
      (hasUserData(active) ||
        active.keep ||
        active.lastClosedAt ||
        active.lastReopenedAt)
    ) {
      conflicts.push({
        tabId: match.tabId,
        recordId: match.recordId,
        activeRecordId: active.id,
      });
      recoveredById.delete(match.recordId);
      continue;
    }
    if (active) remove.add(active.id);
    const record = recoveredById.get(match.recordId);
    record.snapshot = snapshots.get(match.tabId);
    Object.assign(record.lastKnown, {
      groupName: record.snapshot?.groupName,
      groupColor: record.snapshot?.groupColor,
    });
    matches.push(match);
  }
  return {
    records: records
      .filter(({ id }) => !remove.has(id))
      .map((record) => recoveredById.get(record.id) ?? structuredClone(record)),
    matches,
    ambiguous: recovered.ambiguous,
    conflicts,
  };
}
