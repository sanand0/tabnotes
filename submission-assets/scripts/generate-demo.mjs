// @ts-check

import fs from "node:fs/promises";

import { createInitialState, createRecordFromTab } from "../../src/model.js";

const createdAt = "2026-07-01T09:00:00.000Z";
const updatedAt = "2026-07-21T09:00:00.000Z";
const port = 4173;
const categories = {
  research: ["Research", "#2563eb"],
  workshop: ["Workshop", "#7c3aed"],
  travel: ["Travel", "#0891b2"],
  home: ["Home", "#b45309"],
  reading: ["Reading", "#047857"],
  followup: ["Follow-up", "#be123c"],
  ideas: ["Ideas", "#4f46e5"],
  compare: ["Comparisons", "#a21caf"],
};

const items = [
  [
    "research",
    "Research resilient browser sessions",
    "resilient-sessions",
    "Map what should survive a restart and what should remain uncertain.",
    ["Research", "Ideas"],
    "Summarize the identity invariants",
    "Now",
  ],
  [
    "research",
    "Compare lightweight local databases",
    "compare-databases",
    "Test crash-safe indexing without adding a remote service.",
    ["Research"],
    "Benchmark crash-safe indexing",
    "Now",
  ],
  [
    "workshop",
    "Workshop examples to revisit",
    "examples",
    "Keep the strongest hands-on examples for the afternoon session.",
    ["Workshop", "Ideas"],
    "Choose two examples",
    "Soon",
  ],
  [
    "research",
    "Browser recovery edge cases",
    "recovery-edge-cases",
    "Check duplicate titles, reordered tabs, and delayed restore behavior.",
    ["Research", "Follow-up"],
    "Add the ambiguous case",
    "Now",
  ],
  [
    "research",
    "Notes on local-first software",
    "local-first-notes",
    "Distill why local ownership changes the trust model.",
    ["Research", "Reading"],
    "Write a three-line summary",
    "Soon",
  ],
  [
    "travel",
    "Weekend cycling route",
    "cycling-route",
    "Prefer the riverside loop; save the hill route for dry weather.",
    ["Travel"],
    "Check the morning forecast",
    "Soon",
  ],
  [
    "home",
    "Home repair checklist",
    "repair-checklist",
    "Measure the bracket spacing before collecting tools.",
    ["Home", "Follow-up"],
    "Measure bracket spacing",
    "Now",
  ],
  [
    "reading",
    "Reading queue: interface design",
    "interface-design",
    "Start with the chapter on dense tables and progressive disclosure.",
    ["Reading"],
    "Read the table chapter",
    "Someday",
  ],
  [
    "reading",
    "Article to discuss next week",
    "article-next-week",
    "Connect the article's attention model to browser working memory.",
    ["Reading", "Follow-up"],
    "Add one discussion question",
    "Soon",
  ],
  [
    "followup",
    "Follow up next Thursday",
    "next-thursday",
    "Revisit the prototype after the synthetic demo is complete.",
    ["Follow-up"],
    "Review the prototype",
    "Soon",
  ],
  [
    "travel",
    "Packing list for a rainy weekend",
    "rainy-packing",
    "Bring the compact shell, repair kit, and a dry notebook sleeve.",
    ["Travel"],
    "Pack the repair kit",
    "Soon",
  ],
  [
    "workshop",
    "Workshop timing checklist",
    "timing-checklist",
    "Leave ninety seconds for the recovery demonstration.",
    ["Workshop"],
    "Run one timed rehearsal",
    "Now",
  ],
  [
    "home",
    "Measure hallway shelf",
    "hallway-shelf",
    "Compare the narrow shelf depth against the marked wall space.",
    ["Home"],
    "Confirm the final depth",
    "Soon",
  ],
  [
    "research",
    "Local-first sync trade-offs",
    "sync-tradeoffs",
    "Separate portable export from multi-device synchronization.",
    ["Research", "Ideas"],
    "List the non-goals",
    "Someday",
  ],
  [
    "reading",
    "Accessible table interactions",
    "table-interactions",
    "Capture keyboard patterns that work in a dense editable grid.",
    ["Reading", "Workshop"],
    "Test focus order",
    "Soon",
  ],
  [
    "compare",
    "Compare compact tool kits",
    "tool-kits",
    "Favor the smaller kit if it covers the two common repairs.",
    ["Home"],
    "Check the bit sizes",
    "Someday",
  ],
  [
    "home",
    "Recipes to test this month",
    "recipes",
    "Choose two flexible recipes that use the same pantry staples.",
    ["Home", "Ideas"],
    "Pick the first recipe",
    "Someday",
  ],
  [
    "ideas",
    "Questions for the next prototype",
    "prototype-questions",
    "What does the interface do when identity cannot be proved?",
    ["Ideas", "Follow-up"],
    "Rank the open questions",
    "Soon",
  ],
  [
    "travel",
    "Route alternatives near the river",
    "river-alternatives",
    "Keep a shorter return route for a late start.",
    ["Travel"],
    "Mark the shortcut",
    "Someday",
  ],
  [
    "reading",
    "Reading notes on attention",
    "attention-notes",
    "Relate interruption cost to unfinished browser tasks.",
    ["Reading", "Research"],
    "Extract two quotations",
    "Someday",
  ],
  [
    "workshop",
    "Restored workshop outline, attempt A",
    "restored-outline-a",
    "The browser restored two plausible outlines; leave this unresolved.",
    ["Workshop", "Follow-up"],
    "Resolve manually after recovery",
    "Now",
  ],
  [
    "workshop",
    "Restored workshop outline, attempt B",
    "restored-outline-b",
    "A second plausible outline proves that guessing would be unsafe.",
    ["Workshop", "Follow-up"],
    "Compare with attempt A",
    "Now",
  ],
  [
    "research",
    "Research session after a crash",
    "crash-session",
    "Preserve the notes even when the original tab association is missing.",
    ["Research", "Follow-up"],
    "Reattach the unique page",
    "Soon",
  ],
  [
    "travel",
    "Travel map after a crash",
    "travel-map",
    "Keep the route context visible until the correct restored tab is known.",
    ["Travel", "Follow-up"],
    "Verify the restored route",
    "Soon",
  ],
];

const fields = [
  ["notes", "Notes", "notes", "longtext", true],
  ["tags", "Tags", "tags", "tags", true],
  ["next-action", "Next action", "next_action", "text", true],
  ["priority", "Priority", "priority", "select", true],
  ["due-date", "Due date", "due_date", "date", false],
  ["done", "Done", "done", "checkbox", false],
].map(([id, name, machineName, type, visible]) => ({
  id,
  name,
  machineName,
  type,
  visible,
  ...(id === "priority" ? { options: ["Now", "Soon", "Someday"] } : {}),
  createdAt,
  updatedAt,
}));

const state = createInitialState({ now: createdAt });
state.fields = fields;
state.settings.theme = "light";
state.settings.columns = {
  order: [
    "select",
    "status",
    "title",
    "notes",
    "tags",
    "next-action",
    "priority",
    "keep",
    "more",
  ],
  hidden: [
    "url",
    "group",
    "window",
    "index",
    "openedAt",
    "lastViewedAt",
    "lastActiveAt",
    "closedAt",
    "openedFrom",
    "due-date",
    "done",
  ],
  widths: {
    title: 250,
    notes: 310,
    tags: 150,
    "next-action": 220,
    priority: 100,
  },
};

state.records = items.map((item, index) => {
  const [category, title, slug, notes, tags, nextAction, priority] = item;
  const [groupName] = categories[category];
  const url = `http://${category}.localhost:${port}/${category}/${slug}.html`;
  const tab = {
    id: 1001 + index,
    windowId: 1,
    index,
    groupId: -1,
    title,
    url,
    favIconUrl: `http://${category}.localhost:${port}/icons/${category}.svg`,
  };
  const record = createRecordFromTab(tab, {
    id: `demo-record-${String(index + 1).padStart(2, "0")}`,
    now: new Date(Date.parse(createdAt) + index * 3_600_000).toISOString(),
    approximateOpenedAt: false,
  });
  record.lastKnown.groupName = groupName;
  record.fields = {
    notes,
    tags,
    "next-action": nextAction,
    priority,
    "due-date": `2026-07-${String(22 + (index % 7)).padStart(2, "0")}`,
    done: false,
  };
  record.keep = index % 3 === 0 || index >= 20;
  record.retainedEver = index >= 8;
  record.lastActiveAt = new Date(
    Date.parse(createdAt) + (index + 1) * 3_600_000,
  ).toISOString();
  record.lastViewedAt = new Date(
    Date.parse(createdAt) + (index + 1) * 3_600_000 + 900_000,
  ).toISOString();
  record.updatedAt = updatedAt;
  if (index >= 8 && index < 20) {
    record.status = "closed";
    record.tabId = null;
    record.closedAt = updatedAt;
    record.lastClosedAt = updatedAt;
  }
  if (index >= 20) {
    record.status = "unmatched";
    record.tabId = null;
    record.snapshot = {
      tabId: 2001 + index,
      url:
        index < 22
          ? `http://workshop.localhost:${port}/workshop/restored-outline.html`
          : url,
      title: index < 22 ? "Restored workshop outline" : title,
      windowId: 1,
      index,
      groupId: -1,
      groupTitle: groupName,
      groupColor: "blue",
      pinned: false,
      openerUrl: "",
      previousUrl: "",
      nextUrl: "",
    };
  }
  return record;
});

for (const [child, parent] of [
  [2, 0],
  [3, 0],
  [14, 4],
]) {
  const record = state.records[child];
  const source = state.records[parent];
  record.openedFromRecordId = source.id;
  record.openedFromUrl = source.lastKnown.url;
  record.openedFromTitle = source.lastKnown.title;
  record.openedFromAt = record.openedAt;
  record.openedFromMethod = "opener-tab";
}
state.updatedAt = updatedAt;

const root = new URL("../demo/", import.meta.url);
await fs.rm(root, { recursive: true, force: true });
await fs.mkdir(new URL("pages/icons/", root), { recursive: true });
await fs.writeFile(
  new URL("demo-backup.json", root),
  `${JSON.stringify(state, null, 2)}\n`,
);

for (const [category, [label, color]] of Object.entries(categories)) {
  const initial = label.at(0);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${color}"/><text x="32" y="35" text-anchor="middle" dominant-baseline="middle" fill="white" font-family="sans-serif" font-size="34" font-weight="700">${initial}</text></svg>\n`;
  await fs.writeFile(new URL(`pages/icons/${category}.svg`, root), svg);
}

for (const [category, title, slug, notes] of items) {
  const [label, color] = categories[category];
  const directory = new URL(`pages/${category}/`, root);
  await fs.mkdir(directory, { recursive: true });
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="icon" href="/icons/${category}.svg"><style>
body{margin:0;font:18px/1.55 ui-sans-serif,system-ui;color:#172033;background:#f5f7fb}main{max-width:760px;margin:12vh auto;padding:48px;background:white;border-top:8px solid ${color};box-shadow:0 18px 60px #1720331a}small{color:${color};font-weight:700;letter-spacing:.12em;text-transform:uppercase}h1{font-size:44px;line-height:1.1;margin:.4em 0}p{max-width:58ch;color:#475569}</style></head><body><main><small>${label} - synthetic local demo</small><h1>${title}</h1><p>${notes}</p><p>This page contains fictional demonstration content and is served only from a local isolated profile.</p></main></body></html>\n`;
  await fs.writeFile(new URL(`pages/${category}/${slug}.html`, root), html);
}

const restored = items[20];
await fs.writeFile(
  new URL("pages/workshop/restored-outline.html", root),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Restored workshop outline</title><link rel="icon" href="/icons/workshop.svg"></head><body><h1>Restored workshop outline</h1><p>Synthetic ambiguous recovery target.</p></body></html>\n`,
);

console.log(
  `Generated ${state.records.length} synthetic records and ${items.length + 1} local pages`,
);
