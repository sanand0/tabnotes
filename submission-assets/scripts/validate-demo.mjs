// @ts-check

import assert from "node:assert/strict";
import fs from "node:fs/promises";

import {
  createInitialState,
  CURRENT_SCHEMA_VERSION,
  migrateState,
} from "../../src/model.js";
import { applyFilters } from "../../src/query.js";
import { buildTsv, exportJson, importJson } from "../../src/serialization.js";

const source = await fs.readFile(
  new URL("../demo/demo-backup.json", import.meta.url),
  "utf8",
);
const fixture = JSON.parse(source);
const now = "2026-07-21T09:00:00.000Z";
const imported = importJson(createInitialState({ now }), source);
assert.deepEqual(imported.conflicts, []);
const state = migrateState(imported.database, { now });

assert.equal(state.schemaVersion, CURRENT_SCHEMA_VERSION);
assert.equal(state.records.length, 24);
assert.deepEqual(
  Object.fromEntries(
    ["active", "closed", "unmatched"].map((status) => [
      status,
      state.records.filter((record) => record.status === status).length,
    ]),
  ),
  { active: 8, closed: 12, unmatched: 4 },
);
assert.equal(new Set(state.records.map(({ id }) => id)).size, 24);
assert.equal(
  new Set(state.fields.map(({ id }) => id)).size,
  state.fields.length,
);
assert.ok(
  state.records.every((record) =>
    /^http:\/\/[a-z-]+\.localhost:4173\//.test(record.lastKnown?.url),
  ),
);
assert.ok(
  state.records.every(
    (record) =>
      !record.openedFromRecordId ||
      state.records.some(({ id }) => id === record.openedFromRecordId),
  ),
);
assert.deepEqual(migrateState(state, { now }), state);
assert.deepEqual(JSON.parse(exportJson(state)), state);
assert.match(buildTsv(state.records, state.fields), /next_action/);
assert.deepEqual(
  applyFilters(state.records, state.fields, { globalSearch: "crash-safe" }).map(
    ({ id }) => id,
  ),
  ["demo-record-02"],
);
assert.equal(
  fixture.records[20].snapshot.url,
  fixture.records[21].snapshot.url,
);
assert.equal(
  fixture.records[20].snapshot.title,
  fixture.records[21].snapshot.title,
);
console.log(
  "Validated 24 synthetic records through production import, migration, search, JSON, and TSV paths",
);
