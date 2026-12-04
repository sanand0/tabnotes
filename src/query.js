// @ts-check

const fieldType = (field = {}) => String(field.type ?? "text").toLowerCase();
const valueFor = (record, columnId) => {
  const aliases = {
    title: record.title ?? record.lastKnown?.title,
    url: record.url ?? record.lastKnown?.url,
    group: record.group ?? record.groupName ?? record.lastKnown?.groupName,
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
  };
  return Object.hasOwn(aliases, columnId)
    ? aliases[columnId]
    : (record.fieldValues?.[columnId] ??
        record.fields?.[columnId] ??
        record[columnId]);
};
const empty = (value) =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);
const text = (value) =>
  Array.isArray(value)
    ? value.join(" ").toLowerCase()
    : String(value ?? "").toLowerCase();

export function compareFieldValues(left, right, field = {}) {
  if (empty(left) || empty(right))
    return empty(left) === empty(right) ? 0 : empty(left) ? -1 : 1;
  const type = fieldType(field);
  if (type === "number") return Number(left) - Number(right);
  if (type === "date")
    return new Date(String(left)).getTime() - new Date(String(right)).getTime();
  if (type === "checkbox")
    return Number(Boolean(left)) - Number(Boolean(right));
  return String(Array.isArray(left) ? left.join(",") : left).localeCompare(
    String(Array.isArray(right) ? right.join(",") : right),
    undefined,
    { numeric: true, sensitivity: "base" },
  );
}

function passes(value, { operator, value: expected }) {
  if (operator === "isEmpty") return empty(value);
  if (operator === "isNotEmpty") return !empty(value);
  const actualText = text(value);
  if (operator === "contains") return actualText.includes(text(expected));
  if (operator === "doesNotContain")
    return !actualText.includes(text(expected));
  const actualList = Array.isArray(value) ? value.map(text) : [];
  const expectedList = (Array.isArray(expected) ? expected : [expected]).map(
    text,
  );
  if (operator === "containsAny")
    return expectedList.some((item) => actualList.includes(item));
  if (operator === "containsAll")
    return expectedList.every((item) => actualList.includes(item));
  if (operator === "excludes")
    return expectedList.every((item) => !actualList.includes(item));
  if (operator === "oneOf") return expectedList.includes(actualText);
  if (operator === "is") return value === expected;
  if (operator === "equals")
    return value === expected || String(value) === String(expected);
  if (empty(value)) return false;
  if (operator === "below" || operator === "before")
    return (
      compareFieldValues(value, expected, {
        type: operator === "before" ? "date" : "number",
      }) < 0
    );
  if (operator === "above" || operator === "after")
    return (
      compareFieldValues(value, expected, {
        type: operator === "after" ? "date" : "number",
      }) > 0
    );
  if (operator === "range") {
    const type = String(expected?.[0] ?? "").includes("-") ? "date" : "number";
    return (
      compareFieldValues(value, expected[0], { type }) >= 0 &&
      compareFieldValues(value, expected[1], { type }) <= 0
    );
  }
  return true;
}

export function applyFilters(
  records,
  fields,
  { globalSearch = "", filters = [] } = {},
) {
  const searchable = fields.filter((field) =>
    ["text", "longtext", "tags", "select"].includes(fieldType(field)),
  );
  const term = text(globalSearch).trim();
  return records.filter((record) => {
    if (
      term &&
      ![
        record.title ?? record.lastKnown?.title,
        record.url ?? record.lastKnown?.url,
        record.group ?? record.lastKnown?.groupName,
        ...searchable.map(({ id }) => valueFor(record, id)),
      ].some((value) => text(value).includes(term))
    )
      return false;
    return filters.every((filter) =>
      passes(valueFor(record, filter.columnId), filter),
    );
  });
}

export function sortRecords(records, fields, sort) {
  if (!sort?.columnId || !sort.direction) return [...records];
  const field = fields.find(({ id }) => id === sort.columnId) ?? {
    id: sort.columnId,
    type: ["openedAt", "lastViewedAt", "lastActiveAt", "closedAt"].includes(
      sort.columnId,
    )
      ? "date"
      : "text",
  };
  const direction = sort.direction === "desc" ? -1 : 1;
  return [...records].sort(
    (a, b) =>
      direction *
      (compareFieldValues(
        valueFor(a, sort.columnId),
        valueFor(b, sort.columnId),
        field,
      ) || String(a.id).localeCompare(String(b.id))),
  );
}
