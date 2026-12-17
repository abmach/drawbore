import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { checkNotebook, fixMechanical, summarize } from "../lib/checker.js";

const INDEX = `# Project Notebook

- [Context](context.md) — purpose.
- [Glossary](glossary.md) — terms.
- [Principles](principles.md) — rules.
- [Decisions](decisions/) — choices.
- [System behavior](system.md) — behavior.
- [Technical choices](stack.md) — stack.
- [Change Briefs](work/) — transient.
`;

// `checkIndex` walks `decisions/` and `work/` below the directory link, so a
// fixture that adds records must name them here too.
function indexLinks(...links) {
  return `${INDEX}${links.map((link) => `- [${link}](${link})\n`).join("")}`;
}

const ARTIFACTS = {
  "context.md": "# Project Context\n",
  "glossary.md": "# Glossary\n",
  "principles.md": "# Principles\n",
  "system.md": "# System Behavior\n",
  "stack.md": "# Technical Choices\n",
};

function decision({ id, status = "accepted", significance = "durable", date = "2026-11-19", supersededBy = null, slug = "record", body = true }) {
  const lines = ["---", `id: ${id}`, `status: ${status}`, `significance: ${significance}`, `date: ${date}`];
  if (supersededBy !== null) lines.push(`superseded_by: ${supersededBy}`);
  lines.push("---", "", `# Decision ${id}`, "");
  if (body) {
    lines.push(
      "## Context",
      "",
      "Why the decision was needed.",
      "",
      "## Decision",
      "",
      "What was chosen.",
      "",
      "## Rationale",
      "",
      "Why it was chosen.",
      "",
      "## Alternatives considered",
      "",
      "- Alternative — why it was not chosen.",
      "",
      "## Consequences",
      "",
      "- Consequence.",
      "",
    );
  }
  return lines.join("\n");
}

// Records the fixture writes under `decisions/` or `work/` are linked from the
// index by default: the index's nested pass would otherwise report every
// fixture decision as unlinked, which is the checker working, not the fixture.
async function notebookWith(files, dirs = ["decisions", "work"]) {
  const root = await mkdtemp(path.join(os.tmpdir(), "drawbore-checker-"));
  const notebook = path.join(root, ".drawbore");
  await mkdir(notebook, { recursive: true });
  for (const dir of dirs) await mkdir(path.join(notebook, dir), { recursive: true });
  const nested = Object.keys(files)
    .filter((name) => name.includes("/"))
    .sort();
  const all = { ...ARTIFACTS, "index.md": indexLinks(...nested), ...files };
  for (const [name, body] of Object.entries(all)) {
    const full = path.join(notebook, name);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body);
  }
  return { root, notebook };
}

function codes(findings) {
  return findings.map((f) => f.code).sort();
}

test("clean notebook produces no findings", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
    "decisions/0002-second.md": decision({ id: 2, slug: "second" }),
  });
  try {
    assert.deepEqual(await checkNotebook(notebook), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("missing notebook index is reported", async () => {
  const { root, notebook } = await notebookWith({});
  try {
    await rm(path.join(notebook, "index.md"));
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("E009"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("missing non-index required files are reported once, without a spurious E007", async () => {
  const { root, notebook } = await notebookWith({});
  try {
    await rm(path.join(notebook, "principles.md"));
    const findings = await checkNotebook(notebook);
    const e009 = findings.filter((f) => f.code === "E009" && f.file === "principles.md");
    assert.equal(e009.length, 1);
    assert.equal(findings.filter((f) => f.file === "principles.md" && f.code !== "E009").length, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("decision filename must use a numeric prefix and kebab-case slug", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/record.md": decision({ id: 1, slug: "record" }),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("E010"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("missing decision front matter fields are reported", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": "---\nid: 0001\n---\n\n# Decision\n",
  });
  try {
    const findings = await checkNotebook(notebook);
    const found = codes(findings);
    assert.ok(found.includes("E011"));
    assert.ok(found.includes("E012"));
    assert.ok(found.includes("E013"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("invalid decision significance and date are reported", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, significance: "temporary", date: "2026-02-30" }),
  });
  try {
    const findings = await checkNotebook(notebook);
    const found = codes(findings);
    assert.ok(found.includes("E014"));
    assert.ok(found.includes("E015"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("missing decision sections are reported", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, body: false }),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.equal(findings.filter((finding) => finding.code === "E016").length, 5);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("notebook with an empty decisions directory is not an error", async () => {
  const { root, notebook } = await notebookWith({}, ["decisions", "work"]);
  try {
    assert.deepEqual(await checkNotebook(notebook), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("absent notebook is a hard failure (E000)", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "drawbore-checker-"));
  try {
    const findings = await checkNotebook(path.join(root, ".drawbore"));
    assert.deepEqual(codes(findings), ["E000"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("duplicate ids differing only by padding are caught (1 vs 0001)", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
    "decisions/0001-duplicate.md": decision({ id: 1, slug: "duplicate" }),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("E001"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("id/filename mismatch is reported", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0007-record.md": decision({ id: 6, slug: "record" }),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("E002"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("dangling superseded_by is reported", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, status: "superseded", supersededBy: 9 }),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("E003"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("superseded without superseded_by is reported", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, status: "superseded" }),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("E004"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("valid supersession chain is clean", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, status: "superseded", supersededBy: 2 }),
    "decisions/0002-second.md": decision({ id: 2, status: "accepted" }),
  });
  try {
    assert.deepEqual(await checkNotebook(notebook), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("supersession cycle is reported once, attributed to the lowest id", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, status: "superseded", supersededBy: 3, slug: "first" }),
    "decisions/0002-branch.md": decision({ id: 2, status: "superseded", supersededBy: 3, slug: "branch" }),
    "decisions/0003-third.md": decision({ id: 3, status: "superseded", supersededBy: 1, slug: "third" }),
  });
  try {
    const f = await checkNotebook(notebook);
    const e017 = f.filter((x) => x.code === "E017");
    assert.equal(e017.length, 1);
    assert.equal(e017[0].file, "0001-first.md");
    assert.match(e017[0].message, /1 -> 3 -> 1/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("supersession self-loop is reported", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, status: "superseded", supersededBy: 1, slug: "first" }),
  });
  try {
    const f = await checkNotebook(notebook);
    const e017 = f.filter((x) => x.code === "E017");
    assert.equal(e017.length, 1);
    assert.equal(e017[0].file, "0001-first.md");
    assert.match(e017[0].message, /1 -> 1/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("invalid status is reported", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, status: "retired" }),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("E005"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("missing id is reported", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": "---\nstatus: accepted\n---\n\n# First\n",
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("E006"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("missing required heading is reported", async () => {
  const { root, notebook } = await notebookWith({
    "context.md": "No heading here.\n",
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("E007"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("principle without a Source is reported", async () => {
  const { root, notebook } = await notebookWith({
    "principles.md": "# Principles\n\n1. **Keep it simple** — because simple is better.\n",
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("E008"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("accepted record with superseded_by is a warning", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1 }),
    "decisions/0002-second.md": decision({ id: 2, status: "accepted", supersededBy: 1 }),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.ok(codes(findings).includes("W001"));
    assert.equal(summarize(findings).ok, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("S001 ignores terms that only appear inside a larger word", async () => {
  const superseded = [
    "---",
    "id: 1",
    "status: superseded",
    "significance: durable",
    "date: 2026-11-19",
    "---",
    "",
    "# One decidable unit per form",
    "",
    "## Context",
    "",
    "Why.",
    "",
    "## Decision",
    "",
    "What.",
    "",
    "## Rationale",
    "",
    "Why.",
    "",
    "## Alternatives considered",
    "",
    "- A — why not.",
    "",
    "## Consequences",
    "",
    "- Consequence.",
    "",
  ].join("\n");
  const { root, notebook } = await notebookWith({
    "decisions/0001-one-unit.md": superseded,
    "system.md": "# System Behavior\n\nMalformed input is rejected.\n",
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.equal(findings.filter((f) => f.code === "S001").length, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("S001 fires on a whole-word match in system.md", async () => {
  const superseded = [
    "---",
    "id: 1",
    "status: superseded",
    "significance: durable",
    "date: 2026-11-19",
    "---",
    "",
    "# One decidable unit per form",
    "",
    "## Context",
    "",
    "Why.",
    "",
    "## Decision",
    "",
    "What.",
    "",
    "## Rationale",
    "",
    "Why.",
    "",
    "## Alternatives considered",
    "",
    "- A — why not.",
    "",
    "## Consequences",
    "",
    "- Consequence.",
    "",
  ].join("\n");
  const { root, notebook } = await notebookWith({
    "decisions/0001-one-unit.md": superseded,
    "system.md": "# System Behavior\n\nEach form collects one decision.\n",
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.equal(findings.filter((f) => f.code === "S001").length, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("summarize separates errors from warnings", async () => {
  const findings = [
    { code: "E001", file: "a.md", message: "x" },
    { code: "W002", file: null, message: "y" },
    { code: "S001", file: "z.md", message: "w" },
  ];
  const summary = summarize(findings);
  assert.equal(summary.errors.length, 1);
  assert.equal(summary.warnings.length, 1);
  assert.equal(summary.stale.length, 1);
  assert.equal(summary.ok, false);
});

test("--fix aligns the front-matter id to the filename prefix", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0007-record.md": decision({ id: 6, slug: "record" }),
  });
  try {
    const result = await fixMechanical(notebook);
    assert.equal(result.changed, true);
    const text = await readFile(path.join(notebook, "decisions", "0007-record.md"), "utf8");
    assert.match(text, /^id: 0007$/m);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("--fix preserves CRLF line endings on the rewritten id line", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0007-record.md": decision({ id: 6, slug: "record" }).replace(/\n/g, "\r\n"),
  });
  try {
    await fixMechanical(notebook);
    const text = await readFile(path.join(notebook, "decisions", "0007-record.md"), "utf8");
    assert.ok(text.includes("id: 0007\r\n"), "the rewritten id line must keep its CRLF ending");
    assert.ok(!/[^\r]\n/.test(text), "the file must not gain an LF-only line");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("--fix renumbers duplicate ids without touching bodies", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
    "decisions/0001-duplicate.md": decision({ id: 1, slug: "duplicate" }),
  });
  try {
    const result = await fixMechanical(notebook);
    assert.equal(result.changed, true);
    const renamed = await readFile(path.join(notebook, "decisions", "0002-first.md"), "utf8");
    assert.match(renamed, /^id: 0002$/m);
    // The rename moves the record out from under its index link, so --fix
    // updates the map with it and leaves no stale-link finding behind.
    const findings = await checkNotebook(notebook);
    assert.deepEqual(codes(findings), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("--fix allocates duplicate ids above the highest existing id", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
    "decisions/0001-duplicate.md": decision({ id: 1, slug: "duplicate" }),
    "decisions/0007-existing.md": decision({ id: 7, slug: "existing" }),
  });
  try {
    const result = await fixMechanical(notebook);
    assert.equal(result.changed, true);
    const renamed = await readFile(path.join(notebook, "decisions", "0008-first.md"), "utf8");
    assert.match(renamed, /^id: 0008$/m);
    const findings = await checkNotebook(notebook);
    // The original sequence has a deliberate gap, so the checker reports W002;
    // the repair must not add a second gap below the new highest ID.
    assert.deepEqual(codes(findings), ["W002"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("an unreadable required file is E018, not a missing-file E009", async () => {
  const { root, notebook } = await notebookWith({});
  try {
    await rm(path.join(notebook, "context.md"));
    await mkdir(path.join(notebook, "context.md"));
    const findings = await checkNotebook(notebook);
    const unreadable = findings.filter((finding) => finding.code === "E018" && finding.file === "context.md");
    assert.equal(unreadable.length, 1, JSON.stringify(findings));
    assert.match(unreadable[0].message, /^cannot read context\.md:/);
    assert.equal(findings.some((finding) => finding.code === "E009" && finding.file === "context.md"), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a decisions path that is not a directory is E018 and --fix surfaces the error", async () => {
  const { root, notebook } = await notebookWith({});
  try {
    await rm(path.join(notebook, "decisions"), { recursive: true, force: true });
    await writeFile(path.join(notebook, "decisions"), "not a directory\n");
    await assert.rejects(fixMechanical(notebook), /cannot read .*decisions/);
    const findings = await checkNotebook(notebook);
    assert.equal(
      findings.some((finding) => finding.code === "E018" && finding.file === "decisions"),
      true,
      JSON.stringify(findings),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a missing decisions directory stays quiet: no E018 and --fix is a no-op", async () => {
  const { root, notebook } = await notebookWith({});
  try {
    await rm(path.join(notebook, "decisions"), { recursive: true, force: true });
    assert.deepEqual(await fixMechanical(notebook), { fixed: [], changed: false });
    const findings = await checkNotebook(notebook);
    assert.equal(findings.some((finding) => finding.code === "E018"), false, JSON.stringify(findings));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

// Cross-reference codes (work/checker-cross-reference-codes.md, decision 0011):
// broken links outside index.md (W005), superseded_by date inversion (E019),
// and superseded_by status incoherence (E020). These flipped the Phase 0
// characterization tests that pinned the previous silent behavior.

test("a broken link in system.md is W005", async () => {
  const { root, notebook } = await notebookWith({
    "system.md": "# System Behavior\n\nSee [missing](decisions/0099-nope.md).\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.deepEqual(codes(findings), ["W005"]);
    assert.equal(findings[0].file, "system.md");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("superseded_by dating before the superseded record is E019", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first", status: "superseded", date: "2026-06-01", supersededBy: 2 }),
    "decisions/0002-second.md": decision({ id: 2, slug: "second", date: "2025-01-01" }),
  });
  try {
    assert.deepEqual(codes(await checkNotebook(notebook)), ["E019"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("superseded_by pointing at a deprecated decision is E020", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first", status: "superseded", supersededBy: 2 }),
    "decisions/0002-second.md": decision({ id: 2, slug: "second", status: "deprecated" }),
  });
  try {
    assert.deepEqual(codes(await checkNotebook(notebook)), ["E020"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a proposed record declaring superseded_by is E020", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first", status: "proposed", supersededBy: 2 }),
    "decisions/0002-second.md": decision({ id: 2, slug: "second" }),
  });
  try {
    assert.deepEqual(codes(await checkNotebook(notebook)), ["E020"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("supersession with equal dates and an accepted target is clean", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first", status: "superseded", date: "2026-01-01", supersededBy: 2 }),
    "decisions/0002-second.md": decision({ id: 2, slug: "second", date: "2026-01-01" }),
  });
  try {
    assert.deepEqual(await checkNotebook(notebook), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a supersession chain terminating at an accepted decision is clean", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first", status: "superseded", date: "2026-01-01", supersededBy: 2 }),
    "decisions/0002-second.md": decision({ id: 2, slug: "second", status: "superseded", date: "2026-02-01", supersededBy: 3 }),
    "decisions/0003-third.md": decision({ id: 3, slug: "third", date: "2026-03-01" }),
  });
  try {
    assert.deepEqual(await checkNotebook(notebook), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a broken link in a decision body is W005, resolved relative to decisions/", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }).replace("What was chosen.", "What was chosen. See [x](0099-missing.md)."),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.deepEqual(codes(findings), ["W005"]);
    assert.equal(findings[0].file, "decisions/0001-first.md");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("fenced, external, anchor-only, and anchored-existing links are not W005", async () => {
  const { root, notebook } = await notebookWith({
    "system.md": "# System Behavior\n\n```\n[x](missing.md)\n```\n\n[ext](https://example.com/x) [anchor](#section) [ok](context.md#head)\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
  });
  try {
    assert.deepEqual(await checkNotebook(notebook), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a broken link in a work brief is W005 and repeats dedupe per file", async () => {
  const { root, notebook } = await notebookWith({
    "work/brief.md": "# Brief\n\nSee [x](../decisions/0099-nope.md) and [x](../decisions/0099-nope.md).\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.deepEqual(codes(findings), ["W005"]);
    assert.equal(findings[0].file, "work/brief.md");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a link quoted in an inline code span is not W005", async () => {
  const { root, notebook } = await notebookWith({
    "system.md": "# System Behavior\n\nWrite links like `[x](missing.md)` in prose.\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
  });
  try {
    assert.deepEqual(await checkNotebook(notebook), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a URI-escaped link target resolves to the spaced filename", async () => {
  const { root, notebook } = await notebookWith({
    "system.md": "# System Behavior\n\nSee [notes](my%20notes.md).\n",
    "my notes.md": "# Notes\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
  });
  try {
    assert.equal((await checkNotebook(notebook)).some((f) => f.code === "W005"), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("reference-style links resolve through definitions, broken ones are W005", async () => {
  const { root, notebook } = await notebookWith({
    "system.md": "# System Behavior\n\nSee [ok][ctx] and [bad][gone] and [ctx][] again.\n\n[ctx]: context.md\n[gone]: decisions/0099-nope.md\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
  });
  try {
    assert.deepEqual(codes(await checkNotebook(notebook)), ["W005"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a proposed record pointing at a deprecated decision reports a single E020", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first", status: "proposed", supersededBy: 2 }),
    "decisions/0002-second.md": decision({ id: 2, slug: "second", status: "deprecated" }),
  });
  try {
    assert.deepEqual(codes(await checkNotebook(notebook)), ["E020"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("angle-bracket and balanced-paren destinations with parentheses resolve", async () => {
  const { root, notebook } = await notebookWith({
    "system.md": "# System Behavior\n\nSee [a](<notes(1).md>) and [b](notes(1).md).\n",
    "notes(1).md": "# Notes\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
  });
  try {
    assert.equal((await checkNotebook(notebook)).some((f) => f.code === "W005"), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("index links accept URI escapes, balanced parentheses, angle brackets, code spans, and references", async () => {
  const { root, notebook } = await notebookWith({
    "my notes.md": "# Notes\n",
    "notes(1).md": "# Notes\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
  });
  try {
    const index = `${indexLinks("decisions/0001-first.md")}- [Notes](my%20notes.md)\n- [Paren](notes(1).md)\n- [Angle](<my notes.md>)\n- [Ref][notes]\n\n\`[Code](missing.md)\`\n\n[notes]: my%20notes.md\n`;
    await writeFile(path.join(notebook, "index.md"), index);
    assert.deepEqual(await checkNotebook(notebook), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("angle-bracket destinations with spaces resolve in records", async () => {
  const { root, notebook } = await notebookWith({
    "system.md": "# System Behavior\n\nSee [spaced](<my notes.md>).\n",
    "my notes.md": "# Notes\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
  });
  try {
    await writeFile(path.join(notebook, "index.md"), indexLinks("decisions/0001-first.md", "<my notes.md>"));
    assert.deepEqual(await checkNotebook(notebook), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("--fix updates an angle-bracket index link when renumbering a duplicate", async () => {
  const { root, notebook } = await notebookWith({
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
    "decisions/0001-duplicate.md": decision({ id: 1, slug: "duplicate" }),
  });
  try {
    await writeFile(
      path.join(notebook, "index.md"),
      indexLinks("<decisions/0001-first.md>", "decisions/0001-duplicate.md"),
    );
    await fixMechanical(notebook);
    const index = await readFile(path.join(notebook, "index.md"), "utf8");
    assert.match(index, /<decisions\/0002-first\.md>/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("shortcut reference links resolve only when defined", async () => {
  const { root, notebook } = await notebookWith({
    "system.md": "# System Behavior\n\nSee [ctx] and [undefinedlabel] and [gone].\n\n[ctx]: context.md\n[gone]: decisions/0099-nope.md\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first" }),
  });
  try {
    assert.deepEqual(codes(await checkNotebook(notebook)), ["W005"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("S001 ignores terms the superseding decision itself carries", async () => {
  const { root, notebook } = await notebookWith({
    "system.md": "# System Behavior\n\nEach form collects one decision.\n",
    "decisions/0001-first.md": decision({ id: 1, slug: "first", status: "superseded", supersededBy: 2 }).replace("# Decision 1", "# One decidable unit per form"),
    "decisions/0002-second.md": decision({ id: 2, slug: "second" }).replace("What was chosen.", "What was chosen. Each form is one unit."),
  });
  try {
    const findings = await checkNotebook(notebook);
    assert.equal(findings.filter((f) => f.code === "S001").length, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});