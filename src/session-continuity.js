// @ts-check

const timestamp = (value) => {
  if (typeof value === "number")
    return value < 10_000_000_000 ? value * 1000 : value;
  return Date.parse(value ?? "");
};
const recent = (left, right, limit) =>
  Number.isFinite(timestamp(left)) &&
  Number.isFinite(timestamp(right)) &&
  Math.abs(timestamp(left) - timestamp(right)) <= limit;
const page = (value) => value ?? "";

export function matchRecentlyClosedSession(
  record,
  sessions,
  { now = new Date().toISOString() } = {},
) {
  const candidates = sessions
    .filter(({ tab }) => tab?.sessionId)
    .map((session) => {
      const tab = session.tab;
      if (
        page(tab.url) !== page(record.lastKnown?.url) ||
        page(tab.title) !== page(record.lastKnown?.title) ||
        !recent(session.lastModified, record.lastClosedAt ?? now, 15_000)
      )
        return null;
      let score = 6;
      if (tab.windowId === record.lastKnown?.windowId) score += 1;
      if (tab.index === record.lastKnown?.index) score += 2;
      return { sessionId: tab.sessionId, score };
    })
    .filter(Boolean)
    .sort((left, right) => right.score - left.score);
  if (!candidates.length || candidates[1]?.score === candidates[0].score)
    return null;
  return candidates[0].sessionId;
}

export function matchNativeRestoreRecord(
  records,
  tab,
  {
    now = new Date().toISOString(),
    sessionChangedAt = null,
    snapshot = {},
  } = {},
) {
  if (!recent(sessionChangedAt, now, 5_000)) return null;
  const candidates = records
    .filter(
      (record) =>
        record.status === "closed" &&
        record.sessionId &&
        recent(record.lastClosedAt, now, 5 * 60_000) &&
        page(record.lastKnown?.url) === page(tab.url ?? tab.pendingUrl) &&
        page(record.lastKnown?.title) === page(tab.title),
    )
    .map((record) => {
      let structure = 0;
      let score = 6;
      if (record.lastKnown?.windowId === tab.windowId) {
        score += 1;
        structure += 1;
      }
      if (record.lastKnown?.index === tab.index) {
        score += 2;
        structure += 1;
      }
      for (const key of ["previousUrl", "nextUrl"]) {
        if (record.snapshot?.[key] && record.snapshot[key] === snapshot[key]) {
          score += 2;
          structure += 1;
        }
      }
      return structure ? { record, score } : null;
    })
    .filter(Boolean)
    .sort((left, right) => right.score - left.score);
  if (!candidates.length || candidates[1]?.score === candidates[0].score)
    return null;
  return candidates[0].record;
}

export async function restoreSingleTabSession(record, sessionsApi) {
  if (!record.sessionId) return null;
  const restored = await sessionsApi.restore(record.sessionId);
  return restored?.tab ?? null;
}
