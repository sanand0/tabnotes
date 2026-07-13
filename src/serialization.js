// @ts-check

import { CURRENT_SCHEMA_VERSION, FIELD_TYPES } from "./model.js";

export const escapeTsv = (value) =>
  String(value ?? "")
    .replaceAll("\\", "\\\\")
    .replaceAll("\t", "\\t")
    .replaceAll("\r", "\\r")
    .replaceAll("\n", "\\n");
const machineName = (field) => field.key ?? field.machineName ?? field.id;
const read = (record, key) => {
  const known = {
    record_id: record.id,
    status: record.status,
    window: record.windowId ?? record.lastKnown?.windowId,
    index: record.index ?? record.lastKnown?.index,
    group: record.group ?? record.groupName ?? record.lastKnown?.groupName,
    title: record.title ?? record.lastKnown?.title,
    url: record.url ?? record.lastKnown?.url,
    pinned: record.pinned ?? record.lastKnown?.pinned,
    muted: record.muted ?? record.lastKnown?.muted,
    audible: record.audible ?? record.lastKnown?.audible,
    discarded: record.discarded ?? record.lastKnown?.discarded,
    opened_at: record.openedAt,
    last_active_at: record.lastActiveAt,
    last_viewed_at: record.lastViewedAt,
    closed_at: record.closedAt,
    last_closed_at: record.lastClosedAt,
    last_reopened_at: record.lastReopenedAt,
    reopen_count: record.reopenCount,
    opened_from_record_id: record.openedFromRecordId,
    opened_from_url: record.openedFromUrl,
    opened_from_title: record.openedFromTitle,
    opened_from_at: record.openedFromAt,
    opened_from_method: record.openedFromMethod,
  };
  return known[key];
};

export function buildTsv(records, fields, { activeOnly = false } = {}) {
  const fixed = activeOnly
    ? [
        "window",
        "index",
        "group",
        "title",
        "url",
        "pinned",
        "muted",
        "audible",
        "discarded",
        "opened_at",
        "last_active_at",
        "last_viewed_at",
        "last_closed_at",
        "last_reopened_at",
        "reopen_count",
        "opened_from_record_id",
        "opened_from_url",
        "opened_from_title",
        "opened_from_at",
        "opened_from_method",
      ]
    : [
        "record_id",
        "status",
        "window",
        "index",
        "group",
        "title",
        "url",
        "pinned",
        "muted",
        "audible",
        "discarded",
        "opened_at",
        "last_active_at",
        "last_viewed_at",
        "last_closed_at",
        "last_reopened_at",
        "reopen_count",
        "opened_from_record_id",
        "opened_from_url",
        "opened_from_title",
        "opened_from_at",
        "opened_from_method",
        "closed_at",
      ];
  const header = [...fixed, ...fields.map(machineName)];
  const rows = (
    activeOnly ? records.filter(({ status }) => status === "active") : records
  ).map((record) =>
    [
      ...fixed.map((key) => read(record, key)),
      ...fields.map(({ id }) => {
        const value = record.fieldValues?.[id] ?? record.fields?.[id];
        return Array.isArray(value) ? value.join(",") : value;
      }),
    ]
      .map(escapeTsv)
      .join("\t"),
  );
  return [header.join("\t"), ...rows].join("\n");
}

export const exportJson = (database) => JSON.stringify(database, null, 2);
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function importJson(existing, source) {
  const incoming = JSON.parse(source);
  if (
    !incoming ||
    !Number.isInteger(incoming.schemaVersion) ||
    !Array.isArray(incoming.fields) ||
    !Array.isArray(incoming.records) ||
    incoming.records.some((record) => !record || typeof record.id !== "string")
  )
    throw new Error(
      "Import must contain a schemaVersion, fields array, and records array with IDs",
    );
  if (incoming.schemaVersion > CURRENT_SCHEMA_VERSION)
    throw new Error(
      `Import uses newer schema version ${incoming.schemaVersion}`,
    );
  const fieldIds = incoming.fields.map(({ id }) => id);
  const recordIds = incoming.records.map(({ id }) => id);
  if (
    new Set(fieldIds).size !== fieldIds.length ||
    new Set(recordIds).size !== recordIds.length
  )
    throw new Error("Import contains duplicate permanent IDs");
  if (
    incoming.fields.some(
      ({ id, type }) =>
        typeof id !== "string" ||
        !FIELD_TYPES.includes(String(type).toLowerCase()),
    )
  )
    throw new Error("Import contains an invalid field definition");
  const pristineDefaults =
    (existing.records?.length ?? 0) === 0 &&
    (existing.fields?.length ?? 0) <= 2 &&
    (existing.fields ?? []).every(
      (field) =>
        (field.id === "notes" &&
          field.name === "Notes" &&
          String(field.type).toLowerCase() === "longtext") ||
        (field.id === "tags" && field.name === "Tags" && field.type === "tags"),
    );
  if (pristineDefaults)
    return { database: structuredClone(incoming), conflicts: [] };
  const database = structuredClone(existing);
  const conflicts = [];
  database.fields ??= [];
  database.records ??= [];
  for (const [key, value] of Object.entries(incoming))
    if (!(key in database)) database[key] = structuredClone(value);
  for (const incomingField of incoming.fields) {
    const current = database.fields.find(({ id }) => id === incomingField.id);
    if (!current) database.fields.push(structuredClone(incomingField));
    else
      for (const [key, value] of Object.entries(incomingField))
        if (key !== "id" && !equal(current[key], value))
          conflicts.push({
            kind: "field",
            id: current.id,
            key,
            existing: current[key],
            incoming: value,
          });
  }
  for (const incomingRecord of incoming.records) {
    const current = database.records.find(({ id }) => id === incomingRecord.id);
    if (!current) {
      database.records.push(structuredClone(incomingRecord));
      continue;
    }
    const incomingValues =
      incomingRecord.fieldValues ?? incomingRecord.fields ?? {};
    const currentValues = current.fieldValues ?? current.fields ?? {};
    for (const [key, value] of Object.entries(incomingRecord)) {
      if (["id", "fieldValues", "fields"].includes(key)) continue;
      if (!(key in current)) current[key] = structuredClone(value);
      else if (!equal(current[key], value))
        conflicts.push({
          kind: "record",
          id: current.id,
          key,
          existing: current[key],
          incoming: value,
        });
    }
    for (const [fieldId, value] of Object.entries(incomingValues)) {
      if (!(fieldId in currentValues))
        currentValues[fieldId] = structuredClone(value);
      else if (!equal(currentValues[fieldId], value))
        conflicts.push({
          kind: "value",
          id: current.id,
          fieldId,
          existing: currentValues[fieldId],
          incoming: value,
        });
    }
    if (current.fieldValues) current.fieldValues = currentValues;
    else current.fields = currentValues;
  }
  return { database, conflicts };
}
