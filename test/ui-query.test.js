// @ts-check
// @vitest-environment jsdom

import { describe, expect, test } from "vitest";

import { applyFilters, compareFieldValues, sortRecords } from "../src/query.js";

const fields = [
  { id: "text", name: "Text", type: "text" },
  { id: "long", name: "Long", type: "longText" },
  { id: "tags", name: "Tags", type: "tags" },
  { id: "number", name: "Number", type: "number" },
  { id: "date", name: "Date", type: "date" },
  { id: "checkbox", name: "Done", type: "checkbox" },
  { id: "select", name: "Priority", type: "select", options: ["low", "high"] },
];

const records = [
  {
    id: "a",
    status: "active",
    title: "Alpha guide",
    url: "https://alpha.test",
    group: "Research",
    openedAt: "2024-01-01T00:00:00.000Z",
    fieldValues: {
      text: "alpha",
      long: "Read this carefully",
      tags: ["read-later", "work"],
      number: 2,
      date: "2024-02-01",
      checkbox: true,
      select: "high",
    },
  },
  {
    id: "b",
    status: "active",
    title: "Beta reference",
    url: "https://beta.test",
    group: "Research",
    openedAt: "2024-02-01T00:00:00.000Z",
    fieldValues: {
      text: "beta",
      long: "",
      tags: ["work"],
      number: 10,
      date: "2024-03-01",
      checkbox: false,
      select: "low",
    },
  },
  {
    id: "c",
    status: "closed",
    title: "Gamma",
    url: "https://gamma.test/alpha",
    group: "Personal",
    openedAt: "2023-01-01T00:00:00.000Z",
    fieldValues: {},
  },
];

describe("type-aware table queries", () => {
  test("sorts and filters Last viewed and Opened from as typed system columns", () => {
    const enriched = records.map((record, index) => ({
      ...record,
      lastViewedAt: `2024-01-0${index + 1}T00:00:00.000Z`,
      openedFromTitle: index === 0 ? "Inbox" : "",
      openedFromUrl: index === 1 ? "https://source.test/" : "",
    }));
    expect(
      sortRecords(enriched, fields, {
        columnId: "lastViewedAt",
        direction: "desc",
      }).map(({ id }) => id),
    ).toEqual(["c", "b", "a"]);
    expect(
      applyFilters(enriched, fields, {
        filters: [
          { columnId: "openedFrom", operator: "contains", value: "source" },
        ],
      }).map(({ id }) => id),
    ).toEqual(["b"]);
  });

  test.each([
    ["text", "contains", "ALP", ["a"]],
    ["long", "doesNotContain", "carefully", ["b", "c"]],
    ["tags", "containsAny", ["read-later", "other"], ["a"]],
    ["tags", "containsAll", ["read-later", "work"], ["a"]],
    ["tags", "excludes", ["read-later"], ["b", "c"]],
    ["number", "below", 5, ["a"]],
    ["number", "above", 5, ["b"]],
    ["number", "range", [2, 10], ["a", "b"]],
    ["date", "before", "2024-02-15", ["a"]],
    ["date", "after", "2024-02-15", ["b"]],
    ["date", "range", ["2024-02-01", "2024-03-01"], ["a", "b"]],
    ["checkbox", "is", true, ["a"]],
    ["checkbox", "is", false, ["b"]],
    ["select", "oneOf", ["high"], ["a"]],
  ])("filters %s with %s", (columnId, operator, value, expectedIds) => {
    const result = applyFilters(records, fields, {
      globalSearch: "",
      filters: [{ columnId, operator, value }],
    });
    expect(result.map(({ id }) => id)).toEqual(expectedIds);
  });

  test.each(["text", "long", "tags", "number", "date", "checkbox", "select"])(
    "supports empty and non-empty filters for %s",
    (columnId) => {
      expect(
        applyFilters(records, fields, {
          filters: [{ columnId, operator: "isEmpty" }],
        }).map(({ id }) => id),
      ).toEqual(columnId === "long" ? ["b", "c"] : ["c"]);
      expect(
        applyFilters(records, fields, {
          filters: [{ columnId, operator: "isNotEmpty" }],
        }).map(({ id }) => id),
      ).toEqual(columnId === "long" ? ["a"] : ["a", "b"]);
    },
  );

  test("combines global search and different column filters with AND", () => {
    const result = applyFilters(records, fields, {
      globalSearch: "read-later",
      filters: [
        { columnId: "status", operator: "oneOf", value: ["active"] },
        { columnId: "group", operator: "oneOf", value: ["Research"] },
        { columnId: "long", operator: "isNotEmpty" },
      ],
    });
    expect(result.map(({ id }) => id)).toEqual(["a"]);
  });

  test("global search covers title, URL, group, and textual custom fields", () => {
    for (const [term, expected] of [
      ["beta reference", "b"],
      ["gamma.test/alpha", "c"],
      ["personal", "c"],
      ["carefully", "a"],
      ["read-later", "a"],
    ]) {
      expect(
        applyFilters(records, fields, { globalSearch: term }).map(
          ({ id }) => id,
        ),
      ).toContain(expected);
    }
  });

  test.each([
    ["text", ["c", "a", "b"]],
    ["long", ["b", "c", "a"]],
    ["tags", ["c", "a", "b"]],
    ["number", ["c", "a", "b"]],
    ["date", ["c", "a", "b"]],
    ["checkbox", ["c", "b", "a"]],
    ["select", ["c", "a", "b"]],
  ])(
    "sorts %s values by type rather than display coercion",
    (columnId, expectedIds) => {
      expect(
        sortRecords(records, fields, { columnId, direction: "asc" }).map(
          ({ id }) => id,
        ),
      ).toEqual(expectedIds);
      expect(
        sortRecords(records, fields, { columnId, direction: "desc" }).map(
          ({ id }) => id,
        ),
      ).toEqual([...expectedIds].reverse());
    },
  );

  test("compares dates chronologically and numbers numerically", () => {
    expect(
      compareFieldValues("10", "2", { id: "n", name: "N", type: "number" }),
    ).toBeGreaterThan(0);
    expect(
      compareFieldValues("2024-10-01", "2024-2-01", {
        id: "d",
        name: "D",
        type: "date",
      }),
    ).toBeGreaterThan(0);
  });

  test("filters and sorts 5,000 durable records within a reasonable unit-test budget", () => {
    const many = Array.from({ length: 5_000 }, (_, index) => ({
      ...records[index % records.length],
      id: `record-${index}`,
      title: `Tab ${index}`,
      fieldValues: {
        ...records[index % records.length].fieldValues,
        number: 5_000 - index,
      },
    }));
    const started = performance.now();
    const filtered = applyFilters(many, fields, {
      filters: [
        { columnId: "status", operator: "oneOf", value: ["active"] },
        { columnId: "tags", operator: "containsAny", value: ["work"] },
      ],
    });
    const sorted = sortRecords(filtered, fields, {
      columnId: "number",
      direction: "asc",
    });
    const elapsed = performance.now() - started;
    expect(sorted).toHaveLength(3_334);
    expect(sorted[0].fieldValues.number).toBeLessThanOrEqual(
      sorted.at(-1).fieldValues.number,
    );
    expect(elapsed).toBeLessThan(750);
  });
});
