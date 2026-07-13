// @ts-check

import { createRecordFromTab, updateRecordFromTab } from "./model.js";

const weightedKeys = {
  url: 1,
  title: 2,
  index: 2,
  groupTitle: 1,
  groupName: 1,
  groupColor: 1,
  pinned: 1,
  openerUrl: 2,
  previousUrl: 2,
  nextUrl: 2,
};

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

function score(candidate, current) {
  let total = 0;
  let structural = 0;
  for (const [key, weight] of Object.entries(weightedKeys)) {
    if (
      candidate?.[key] === undefined ||
      current?.[key] === undefined ||
      candidate[key] !== current[key]
    )
      continue;
    total += weight;
    if (key !== "url") structural += 1;
  }
  const hasNeighbour = ["openerUrl", "previousUrl", "nextUrl"].some(
    (key) => candidate?.[key] && candidate[key] === current?.[key],
  );
  return structural >= 3 && total >= 7 && (hasNeighbour || total >= 9)
    ? total
    : 0;
}

export function reconcileStartup(
  records,
  tabs,
  {
    now = new Date().toISOString(),
    snapshots = new Map(),
    createId = () => crypto.randomUUID(),
  } = {},
) {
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
          .filter((item) => item.score === best && best >= 7)
          .map(({ tab }) => tab.id),
      ];
    }),
  );

  for (const tab of tabs) {
    const current = snapshots.get(tab.id) ?? {};
    const ranked = rankings.get(tab.id);
    const best = ranked[0]?.score ?? 0;
    const tied = ranked.filter((item) => item.score === best && best >= 7);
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
  return { records: next, matches, ambiguous, rejected };
}
