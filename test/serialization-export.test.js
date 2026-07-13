// @ts-check

import { describe, expect, test } from "vitest";

import {
  buildTsv,
  escapeTsv,
  exportJson,
  importJson,
} from "../src/serialization.js";
import { createInitialState } from "../src/model.js";

const fields = [
  { id: "notes-id", key: "notes", name: "Notes", type: "longText" },
  { id: "tags-id", key: "tags", name: "Tags", type: "tags" },
  { id: "effort-id", key: "effort", name: "Effort", type: "number" },
];

const records = [
  {
    id: "r1",
    status: "active",
    tabId: 7,
    windowId: 2,
    index: 3,
    group: "Work",
    title: "A\tTitle",
    url: "https://example.test/a\\b",
    pinned: true,
    openedAt: "2024-01-01T00:00:00.000Z",
    lastActiveAt: "2024-01-02T00:00:00.000Z",
    lastViewedAt: "2024-01-02T01:00:00.000Z",
    lastClosedAt: null,
    lastReopenedAt: "2024-01-01T03:00:00.000Z",
    reopenCount: 2,
    openedFromRecordId: "source-1",
    openedFromUrl: "https://source.test/",
    openedFromTitle: "Source",
    openedFromAt: "2024-01-01T00:00:01.000Z",
    openedFromMethod: "navigation-target",
    fieldValues: {
      "notes-id": "line 1\r\nline 2",
      "tags-id": ["one", "two"],
      "effort-id": 3,
    },
  },
  {
    id: "r2",
    status: "closed",
    windowId: 1,
    index: 0,
    title: "Archived",
    url: "https://example.test/old",
    pinned: false,
    openedAt: "2023-01-01T00:00:00.000Z",
    closedAt: "2024-01-03T00:00:00.000Z",
    fieldValues: { "notes-id": "keep" },
  },
];

describe("TSV serialization", () => {
  test.each([
    ["back\\slash", "back\\\\slash"],
    ["a\tb", "a\\tb"],
    ["a\rb", "a\\rb"],
    ["a\nb", "a\\nb"],
    ["a\\\t\r\nb", "a\\\\\\t\\r\\nb"],
  ])("escapes %j deterministically", (input, expected) => {
    expect(escapeTsv(input)).toBe(expected);
  });

  test("uses fixed machine-friendly columns followed by custom fields in configured order", () => {
    const tsv = buildTsv(records, fields, { activeOnly: true });
    const [header, row] = tsv.split("\n");
    expect(header).toBe(
      "window\tindex\tgroup\ttitle\turl\tpinned\tmuted\taudible\tdiscarded\topened_at\tlast_active_at\tlast_viewed_at\tlast_closed_at\tlast_reopened_at\treopen_count\topened_from_record_id\topened_from_url\topened_from_title\topened_from_at\topened_from_method\tnotes\ttags\teffort",
    );
    expect(row).toContain("A\\tTitle");
    expect(row).toContain("https://example.test/a\\\\b");
    expect(row).toContain("line 1\\r\\nline 2");
    expect(row).toContain("one,two");
    expect(tsv).not.toContain("Archived");
  });

  test("all-record TSV includes status and every durable record", () => {
    const tsv = buildTsv(records, fields, { activeOnly: false });
    expect(tsv.split("\n")[0].split("\t")).toContain("status");
    for (const column of [
      "last_viewed_at",
      "last_closed_at",
      "last_reopened_at",
      "reopen_count",
      "opened_from_record_id",
      "opened_from_url",
      "opened_from_title",
      "opened_from_at",
      "opened_from_method",
    ])
      expect(tsv.split("\n")[0].split("\t")).toContain(column);
    expect(tsv).toContain("active");
    expect(tsv).toContain("closed");
    expect(tsv).toContain("Archived");
  });

  test("adding or reordering a field changes the dynamic header without code changes", () => {
    const added = { id: "owner-id", key: "owner", name: "Owner", type: "text" };
    expect(
      buildTsv(records, [added, ...fields], { activeOnly: true }).split(
        "\n",
      )[0],
    ).toMatch(/\towner\tnotes\ttags\teffort$/);
  });
});

describe("lossless JSON export and conflict-safe import", () => {
  const database = {
    schemaVersion: 2,
    fields,
    records,
    settings: {
      columns: { hidden: ["url"] },
      filters: [{ columnId: "status", operator: "oneOf", value: ["active"] }],
    },
    futureTopLevel: { preserve: true },
  };

  test("exports schema, definitions, all statuses, associations, timestamps, settings, and unknown keys", () => {
    const parsed = JSON.parse(exportJson(database));
    expect(parsed).toEqual(database);
    expect(parsed.records.map(({ status }) => status)).toEqual([
      "active",
      "closed",
    ]);
    expect(parsed.records[0]).toMatchObject({
      tabId: 7,
      openedAt: expect.any(String),
      lastActiveAt: expect.any(String),
      lastViewedAt: expect.any(String),
      openedFromMethod: "navigation-target",
    });
    expect(parsed.futureTopLevel).toEqual({ preserve: true });
  });

  test("validates the complete import before changing existing state", () => {
    const existing = structuredClone(database);
    expect(() =>
      importJson(existing, '{"schemaVersion":2,"records":"bad"}'),
    ).toThrow(/records/i);
    expect(existing).toEqual(database);
  });

  test("merges by permanent record and field IDs and reports rather than overwrites conflicts", () => {
    const existing = structuredClone(database);
    const incoming = structuredClone(database);
    incoming.records[0].title = "Conflicting title";
    incoming.records[0].fieldValues["notes-id"] = "Conflicting notes";
    incoming.records.push({ ...records[1], id: "r3", title: "New record" });
    incoming.fields[0].name = "Renamed Notes";

    const result = importJson(existing, JSON.stringify(incoming));
    expect(result.database.records.find(({ id }) => id === "r1")?.title).toBe(
      records[0].title,
    );
    expect(
      result.database.records.find(({ id }) => id === "r1")?.fieldValues[
        "notes-id"
      ],
    ).toBe("line 1\r\nline 2");
    expect(result.database.records.find(({ id }) => id === "r3")?.title).toBe(
      "New record",
    );
    expect(
      result.database.fields.find(({ id }) => id === "notes-id")?.name,
    ).toBe("Notes");
    expect(result.conflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "record", id: "r1", key: "title" }),
        expect.objectContaining({
          kind: "value",
          id: "r1",
          fieldId: "notes-id",
        }),
        expect.objectContaining({ kind: "field", id: "notes-id", key: "name" }),
      ]),
    );
  });

  test("preserves unknown future-compatible keys while merging", () => {
    const incoming = structuredClone(database);
    incoming.futureTopLevel = { preserve: "incoming" };
    incoming.records.push({
      ...records[1],
      id: "r-future",
      futureRecordKey: { nested: 1 },
    });
    const result = importJson(
      { schemaVersion: 2, fields: [], records: [], settings: {} },
      JSON.stringify(incoming),
    );
    expect(result.database.futureTopLevel).toEqual({ preserve: "incoming" });
    expect(
      result.database.records.find(({ id }) => id === "r-future")
        .futureRecordKey,
    ).toEqual({ nested: 1 });
  });

  test("restores the complete backup into a fresh database", () => {
    const result = importJson(
      createInitialState({ now: "2026-01-01T00:00:00Z" }),
      JSON.stringify(database),
    );
    expect(result.conflicts).toEqual([]);
    expect(result.database).toEqual(database);
  });

  test("rejects newer schemas and duplicate permanent IDs before modifying state", () => {
    expect(() =>
      importJson(database, JSON.stringify({ ...database, schemaVersion: 4 })),
    ).toThrow(/newer|version/i);
    expect(() =>
      importJson(
        database,
        JSON.stringify({ ...database, records: [records[0], records[0]] }),
      ),
    ).toThrow(/duplicate/i);
  });
});
