// Structural linter for a Drawbore record.
//
// Scope is deliberately narrow: only invariants that are mechanically decidable
// from the record files themselves. Semantic questions are NOT checked here.

import { readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const STATUSES = new Set(["proposed", "accepted", "deprecated", "superseded"]);
const SIGNIFICANCES = new Set(["durable", "architectural"]);
const DECISION_FILE = /^(\d+)-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;
const FRONT_MATTER_ID = /^id:\s*(\d+)\s*$/m;
const FRONT_MATTER_STATUS = /^status:\s*([A-Za-z-]+)\s*$/m;
const FRONT_MATTER_SIGNIFICANCE = /^significance:\s*([A-Za-z-]+)\s*$/m;
const FRONT_MATTER_DATE = /^date:\s*(\S+)\s*$/m;
const FRONT_MATTER_SUPERSEDED_BY = /^superseded_by:\s*(\d+)\s*$/m;
const FRONT_MATTER_BLOCK = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const REQUIRED_DECISION_SECTIONS = [
  "Context",
  "Decision",
  "Rationale",
  "Alternatives considered",
  "Consequences",
];

function frontMatter(text) {
  const match = String(text).match(FRONT_MATTER_BLOCK);
  return match ? match[1] : "";
}

function hasHeading(text, heading) {
  return stripFences(text).split("\n").some((line) => line.trim() === heading);
}

function validIsoDate(value) {
  const match = String(value).match(ISO_DATE);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const timestamp = Date.UTC(year, month - 1, day);
  const date = new Date(timestamp);
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

const REQUIRED_HEADINGS = {
  "index.md": "# Project Notebook",
  "context.md": "# Project Context",
  "glossary.md": "# Glossary",
  "principles.md": "# Principles",
  "system.md": "# System Behavior",
  "stack.md": "# Technical Choices",
};

// Missing is a finding the record can describe; an unreadable file is a
// different failure and must not masquerade as missing (E009/E000) or vanish.
function isMissing(error) {
  return error?.code === "ENOENT";
}

function unreadableFinding(file, error) {
  return { code: "E018", file, message: `cannot read ${file ?? "notebook"}: ${error.message}` };
}

function stripFences(text) {
  const lines = String(text).split("\n");
  const out = [];
  let fence = null;
  for (const line of lines) {
    const m = line.match(/^\s*(```+|~~~+)/);
    if (m) {
      if (fence === null) fence = m[1][0];
      else if (m[1][0] === fence) fence = null;
      out.push("");
      continue;
    }
    out.push(fence === null ? line : "");
  }
  return out.join("\n");
}

function stripCode(text) {
  return stripFences(text).replace(/`[^`]*`/g, " ");
}

function parseDestination(raw) {
  const trimmed = raw.trim();
  if (trimmed.startsWith("<")) {
    const end = trimmed.indexOf(">");
    if (end !== -1) return trimmed.slice(1, end);
  }
  return trimmed.split(/\s+/)[0] ?? "";
}

// Scan inline `[text](destination)` links, including angle-bracket
// destinations with spaces and bare destinations with balanced parentheses.
// Positions point at the destination itself so callers can rewrite it without
// disturbing the surrounding link text or title.
function scanInlineLinks(text) {
  const links = [];
  for (let at = text.indexOf("]("); at !== -1;) {
    let i = at + 2;
    if (text[i] === "<") {
      const end = text.indexOf(">", i);
      if (end === -1) break;
      const destination = text.slice(i + 1, end);
      links.push({ destination, start: i + 1, end });
      at = text.indexOf("](", end);
    } else {
      const start = i;
      let depth = 0;
      for (; i < text.length; i += 1) {
        if (text[i] === "(") depth += 1;
        else if (text[i] === ")") {
          if (depth === 0) break;
          depth -= 1;
        }
      }
      const raw = text.slice(start, i);
      const destination = parseDestination(raw);
      const offset = raw.indexOf(destination);
      const destinationStart = start + (offset === -1 ? 0 : offset);
      links.push({ destination, start: destinationStart, end: destinationStart + destination.length });
      at = text.indexOf("](", i);
    }
  }
  return links;
}

function extractLinks(text) {
  const stripped = stripCode(text);
  const definitions = new Map();
  for (const match of stripped.matchAll(/^\s{0,3}\[([^\]]+)\]:\s*(.+)$/gm)) {
    definitions.set(match[1].trim().toLowerCase(), parseDestination(match[2]));
  }
  const links = scanInlineLinks(stripped).map((link) => link.destination);
  for (const match of stripped.matchAll(/\[([^\]]+)\]\[([^\]]*)\]/g)) {
    const target = definitions.get((match[2] || match[1]).trim().toLowerCase());
    if (target !== undefined) links.push(target);
  }
  for (const match of stripped.matchAll(/\[([^\]]+)\](?![\[(]|:)/g)) {
    const target = definitions.get(match[1].trim().toLowerCase());
    if (target !== undefined) links.push(target);
  }
  return links;
}

function normalizeLinkTarget(raw) {
  let href = raw.trim();
  if (href.startsWith("<") && href.endsWith(">")) href = href.slice(1, -1);
  href = href.replace(/#.*$/, "").replace(/^\.\//, "");
  if (!href || href.startsWith("//") || /^[a-z]+:/i.test(href)) return null;
  let decoded = href;
  try {
    decoded = decodeURIComponent(href);
  } catch {
    // Malformed escapes stay literal; stat decides.
  }
  return { href, decoded };
}

async function checkArtifacts(notebookDir, findings) {
  let principles;
  for (const [file, heading] of Object.entries(REQUIRED_HEADINGS)) {
    let text;
    try {
      text = await readFile(path.join(notebookDir, file), "utf8");
    } catch (error) {
      if (isMissing(error)) {
        findings.push({
          code: "E009",
          file,
          message: file === "index.md"
            ? "missing required notebook index"
            : `missing required notebook file: ${file}`,
        });
      } else {
        findings.push(unreadableFinding(file, error));
      }
      continue;
    }
    if (file === "principles.md") principles = text;
    if (!hasHeading(text, heading)) {
      findings.push({
        code: "E007",
        file,
        message: `missing required heading "${heading}"`,
      });
    }
  }

  // A missing principles.md already produced its E009 above; nothing more to check.
  if (principles === undefined) return;
  // A principle may wrap: the `Source:` note can sit on a continuation line
  // after the numbered opener. Scan the whole block from one numbered line to
  // the next (or EOF) rather than only the first line.
  const principleLines = stripFences(principles).split("\n");
  const rules = [];
  for (let index = 0; index < principleLines.length; index += 1) {
    if (!/^\s*\d+[.)]\s+\*\*/.test(principleLines[index])) continue;
    const block = [principleLines[index]];
    let cursor = index + 1;
    while (cursor < principleLines.length && !/^\s*\d+[.)]\s+\*\*/.test(principleLines[cursor])) {
      block.push(principleLines[cursor]);
      cursor += 1;
    }
    rules.push(block.join("\n"));
    index = cursor - 1;
  }
  for (const rule of rules) {
    if (!/Source:/i.test(rule)) {
      findings.push({
        code: "E008",
        file: "principles.md",
        message: `principle has no Source: ${rule.trim().slice(0, 80)}`,
      });
    }
  }
}

async function checkIndex(notebookDir, findings) {
  const indexPath = path.join(notebookDir, "index.md");
  let indexText;
  try {
    indexText = await readFile(indexPath, "utf8");
  } catch (error) {
    if (!isMissing(error)) findings.push(unreadableFinding("index.md", error));
    return;
  }

  const linkTargets = new Map();
  for (const raw of extractLinks(indexText)) {
    const normalized = normalizeLinkTarget(raw);
    if (!normalized) continue;
    const target = normalized.decoded.replace(/\/+$/, "");
    if (target && !linkTargets.has(target)) linkTargets.set(target, normalized.href);
  }

  let top;
  try {
    top = await readdir(notebookDir, { withFileTypes: true });
  } catch (error) {
    if (!isMissing(error)) findings.push(unreadableFinding(null, error));
    return;
  }
  const artifacts = top
    .filter((entry) =>
      (entry.isFile() && entry.name.endsWith(".md") && entry.name !== "index.md") ||
      (entry.isDirectory() && (entry.name === "decisions" || entry.name === "work")),
    )
    .map((entry) => entry.name);

  for (const name of artifacts) {
    if (!linkTargets.has(name)) {
      const label = name === "decisions" || name === "work" ? `${name}/` : name;
      findings.push({
        code: "W003",
        file: "index.md",
        message: `top-level ${label} is not linked from the index`,
      });
    }
  }

  for (const [target, href] of linkTargets) {
    const resolved = path.join(notebookDir, target);
    let statError = null;
    try {
      await stat(resolved);
    } catch (error) {
      statError = error;
    }
    if (statError !== null && !isMissing(statError)) {
      findings.push(unreadableFinding(href, statError));
    } else if (statError !== null) {
      findings.push({
        code: "W004",
        file: "index.md",
        message: `index link target does not exist: ${href}`,
      });
    }
  }

  // The index links the `decisions/` and `work/` directories, so the map stops
  // at that depth unless each record inside them is checked too. A decision the
  // index never names is one an agent following the index will not read.
  for (const directory of ["decisions", "work"]) {
    if (!linkTargets.has(directory)) continue;
    let nested;
    try {
      nested = await readdir(path.join(notebookDir, directory), { withFileTypes: true });
    } catch (error) {
      if (!isMissing(error)) findings.push(unreadableFinding(directory, error));
      continue;
    }
    for (const entry of nested) {
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      if (linkTargets.has(`${directory}/${entry.name}`)) continue;
      findings.push({
        code: "W003",
        file: "index.md",
        message: `${directory}/${entry.name} is not linked from the index`,
      });
    }
  }
}
// Relative links in every record except index.md (whose links checkIndex
// already validates as W004): a link target that does not exist is W005.
// Resolution is relative to the containing file, so `../decisions/x.md` from
// a work brief and `decisions/x.md` from an artifact both land correctly.
// Anchors, fenced code, inline code spans, external URLs, and link titles
// follow the index check's parsing; reference-style links resolve through
// their definitions. Anchor existence inside an existing file is not checked.
async function checkRecordLinks(notebookDir, findings) {
  const queue = [notebookDir];
  while (queue.length > 0) {
    const dir = queue.pop();
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (!isMissing(error)) {
        findings.push(unreadableFinding(path.relative(notebookDir, dir).split(path.sep).join("/"), error));
      }
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        queue.push(full);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
      const rel = path.relative(notebookDir, full).split(path.sep).join("/");
      if (rel === "index.md") continue;
      let text;
      try {
        text = await readFile(full, "utf8");
      } catch (error) {
        if (isMissing(error)) continue;
        findings.push(unreadableFinding(rel, error));
        continue;
      }
      const hrefs = extractLinks(text);
      const seen = new Set();
      for (const raw of hrefs) {
        const normalized = normalizeLinkTarget(raw);
        if (!normalized) continue;
        const { href, decoded } = normalized;
        if (seen.has(decoded)) continue;
        seen.add(decoded);
        const resolved = path.join(path.dirname(full), decoded);
        try {
          await stat(resolved);
        } catch (error) {
          if (isMissing(error)) {
            findings.push({ code: "W005", file: rel, message: `link target does not exist: ${href}` });
          } else {
            findings.push(unreadableFinding(href, error));
          }
        }
      }
    }
  }
}

export async function checkNotebook(notebookDir) {
  const findings = [];

  let notebookEntries;
  try {
    notebookEntries = await stat(notebookDir);
  } catch (error) {
    if (isMissing(error)) {
      findings.push({ code: "E000", file: null, message: `no notebook at ${notebookDir}` });
    } else {
      findings.push(unreadableFinding(null, error));
    }
    return findings;
  }
  if (!notebookEntries.isDirectory()) {
    findings.push({ code: "E000", file: null, message: `notebook path is not a directory: ${notebookDir}` });
    return findings;
  }

  await checkArtifacts(notebookDir, findings);
  await checkIndex(notebookDir, findings);
  await checkRecordLinks(notebookDir, findings);

  const decisionsDir = path.join(notebookDir, "decisions");
  let entries;
  try {
    entries = await readdir(decisionsDir, { withFileTypes: true });
    entries.sort((a, b) => byName(a.name, b.name));
  } catch (error) {
    if (!isMissing(error)) findings.push(unreadableFinding("decisions", error));
    entries = [];
  }

  const records = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const fileMatch = entry.name.match(DECISION_FILE);
    let text;
    try {
      text = await readFile(path.join(decisionsDir, entry.name), "utf8");
    } catch (error) {
      if (isMissing(error)) continue;
      findings.push(unreadableFinding(entry.name, error));
      continue;
    }
    const matter = frontMatter(text);
    const idMatch = matter.match(FRONT_MATTER_ID);
    const statusMatch = matter.match(FRONT_MATTER_STATUS);
    const significanceMatch = matter.match(FRONT_MATTER_SIGNIFICANCE);
    const dateMatch = matter.match(FRONT_MATTER_DATE);
    const supersededByMatch = matter.match(FRONT_MATTER_SUPERSEDED_BY);
    const titleMatch = text.match(/^#\s+(.+)$/m);

    records.push({
      file: entry.name,
      fileId: fileMatch ? fileMatch[1] : null,
      id: idMatch ? idMatch[1] : null,
      numId: idMatch ? Number(idMatch[1]) : null,
      status: statusMatch ? statusMatch[1].toLowerCase() : null,
      significance: significanceMatch ? significanceMatch[1].toLowerCase() : null,
      date: dateMatch ? dateMatch[1] : null,
      supersededBy: supersededByMatch ? supersededByMatch[1] : null,
      numSupersededBy: supersededByMatch ? Number(supersededByMatch[1]) : null,
      title: titleMatch ? titleMatch[1].trim() : "",
      text,
    });
  }

  for (const record of records) {
    if (record.fileId === null) {
      findings.push({
        code: "E010",
        file: record.file,
        message: "decision filename must use a numeric prefix followed by a kebab-case slug",
      });
    }
    if (record.id === null) {
      findings.push({ code: "E006", file: record.file, message: "decision file has no numeric id in front matter" });
    }
    if (record.status === null) {
      findings.push({ code: "E011", file: record.file, message: "decision file has no status in front matter" });
    }
    if (record.significance === null) {
      findings.push({ code: "E012", file: record.file, message: "decision file has no significance in front matter" });
    }
    if (record.date === null) {
      findings.push({ code: "E013", file: record.file, message: "decision file has no date in front matter" });
    }
  }

  for (const record of records) {
    if (record.fileId !== null && record.id !== null && Number(record.fileId) !== Number(record.id)) {
      findings.push({
        code: "E002",
        file: record.file,
        message: `front-matter id ${record.id} does not match filename prefix ${record.fileId}`,
      });
    }
  }

  const byId = new Map();
  for (const record of records) {
    if (record.numId === null) continue;
    if (!byId.has(record.numId)) byId.set(record.numId, []);
    byId.get(record.numId).push(record.file);
  }
  for (const [id, files] of byId) {
    if (files.length > 1) {
      findings.push({
        code: "E001",
        file: files.join(", "),
        message: `id ${id} is declared by ${files.length} decision files`,
      });
    }
  }

  for (const record of records) {
    if (record.status !== null && !STATUSES.has(record.status)) {
      findings.push({ code: "E005", file: record.file, message: `invalid status "${record.status}"` });
    }
    if (record.significance !== null && !SIGNIFICANCES.has(record.significance)) {
      findings.push({
        code: "E014",
        file: record.file,
        message: `invalid significance "${record.significance}" (expected durable or architectural)`,
      });
    }
    if (record.date !== null && !validIsoDate(record.date)) {
      findings.push({
        code: "E015",
        file: record.file,
        message: `invalid date "${record.date}" (expected YYYY-MM-DD)`,
      });
    }
    for (const section of REQUIRED_DECISION_SECTIONS) {
      if (hasHeading(record.text, `## ${section}`)) continue;
      findings.push({
        code: "E016",
        file: record.file,
        message: `missing required decision section "## ${section}"`,
      });
    }
  }

  const idToRecord = new Map();
  for (const record of records) {
    if (record.numId !== null && !idToRecord.has(record.numId)) idToRecord.set(record.numId, record);
  }

  for (const record of records) {
    if (record.status === "superseded" && record.supersededBy === null) {
      findings.push({
        code: "E004",
        file: record.file,
        message: "record is marked superseded but declares no superseded_by",
      });
    }
    if (record.numSupersededBy === null) continue;
    const target = idToRecord.get(record.numSupersededBy);
    if (!target) {
      findings.push({
        code: "E003",
        file: record.file,
        message: `superseded_by ${record.supersededBy} points at a decision that does not exist`,
      });
      continue;
    }
    if (record.status === "accepted") {
      findings.push({
        code: "W001",
        file: record.file,
        message: `accepted record declares superseded_by ${record.supersededBy}`,
      });
    }
    const declarerStatusInvalid = record.status === "proposed" || record.status === "deprecated";
    if (declarerStatusInvalid) {
      findings.push({
        code: "E020",
        file: record.file,
        message: `${record.status} record declares superseded_by ${record.supersededBy} (only a superseded record may)`,
      });
    }
    // Supersession may chain (1 superseded by 2, itself superseded by 3):
    // judge the terminal record, not the intermediate. Missing links and
    // cycles are E003/E017 on their own records, so stop there.
    let terminal = target;
    const visited = new Set([record.numId]);
    while (terminal.status === "superseded" && terminal.numSupersededBy !== null && !visited.has(terminal.numSupersededBy)) {
      visited.add(terminal.numSupersededBy);
      const next = idToRecord.get(terminal.numSupersededBy);
      if (!next) break;
      terminal = next;
    }
    if (!declarerStatusInvalid && terminal.status !== null && terminal.status !== "accepted" && terminal.status !== "superseded") {
      findings.push({
        code: "E020",
        file: record.file,
        message: `superseded_by ${record.supersededBy} terminates at a ${terminal.status} decision (expected an accepted decision)`,
      });
    }
    if (
      record.status === "superseded" &&
      validIsoDate(record.date ?? "") &&
      validIsoDate(target.date ?? "") &&
      target.date < record.date
    ) {
      findings.push({
        code: "E019",
        file: record.file,
        message: `superseded_by ${record.supersededBy} is dated ${target.date}, before this record's date ${record.date}`,
      });
    }
  }

  // A superseded_by chain must terminate at a decision nothing supersedes.
  // A cycle has no such head, so nothing in it is authoritative; flag each
  // distinct cycle once, attributed to its lowest-numbered member.
  const safe = new Set();
  const reportedCycles = new Set();
  for (const start of idToRecord.values()) {
    const index = new Map();
    const path = [];
    let current = start;
    while (current) {
      const id = current.numId;
      if (index.has(id)) {
        const cycle = path.slice(index.get(id)).map((record) => record.numId);
        const minPosition = cycle.indexOf(Math.min(...cycle));
        const rotation = cycle.slice(minPosition).concat(cycle.slice(0, minPosition));
        const key = rotation.join(">");
        if (!reportedCycles.has(key)) {
          reportedCycles.add(key);
          const first = idToRecord.get(rotation[0]);
          findings.push({
            code: "E017",
            file: first.file,
            message: `superseded_by chain cycles: ${rotation.join(" -> ")} -> ${rotation[0]}`,
          });
        }
        break;
      }
      if (safe.has(id)) break;
      index.set(id, path.length);
      path.push(current);
      const nextId = current.numSupersededBy;
      current = nextId === null ? null : idToRecord.get(nextId) ?? null;
    }
    for (const record of path) safe.add(record.numId);
  }

  const uniqueIds = [...new Set(records.map((record) => record.numId).filter((id) => id !== null))].sort((a, b) => a - b);
  for (let index = 1; index < uniqueIds.length; index += 1) {
    if (uniqueIds[index] !== uniqueIds[index - 1] + 1) {
      findings.push({
        code: "W002",
        file: null,
        message: `id sequence jumps from ${uniqueIds[index - 1]} to ${uniqueIds[index]} (expected if a record was removed; ids are never reused)`,
      });
    }
  }

  findings.push(...(await staleCandidates(notebookDir, records)));
  return findings;
}

function byName(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "use", "using",
  "keep", "must", "should", "when", "are", "was", "were", "has", "have", "not",
  "but", "its", "their", "they", "them", "than", "then", "also", "only", "all",
  "any", "each", "per", "via", "onto", "over", "under", "after", "before",
]);

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function significantTerms(text) {
  return [...new Set(
    (text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 4 && !STOPWORDS.has(word)),
  )];
}

async function staleCandidates(notebookDir, records) {
  const out = [];
  const truthFiles = ["system.md", "stack.md"];
  const truthText = {};
  for (const file of truthFiles) {
    try {
      truthText[file] = (await readFile(path.join(notebookDir, file), "utf8")).toLowerCase();
    } catch {
      truthText[file] = "";
    }
  }

  for (const record of records) {
    if (record.status !== "superseded") continue;
    // Terms the superseding decision itself carries cannot be evidence that
    // superseded guidance still reads as current: the successor legitimately
    // uses the same vocabulary (e.g. "form" in both 0006 and 0008 here).
    const successor = record.numSupersededBy === null ? undefined : records.find((r) => r.numId === record.numSupersededBy);
    const successorTerms = new Set(successor ? significantTerms(successor.text || "") : []);
    const terms = significantTerms(record.title || "").filter((term) => !successorTerms.has(term));
    for (const file of truthFiles) {
      const hits = terms.filter((term) => new RegExp(`\\b${escapeRegExp(term)}\\b`).test(truthText[file]));
      if (hits.length > 0) {
        out.push({
          code: "S001",
          file: `${file} (candidate from ${record.file})`,
          message: `superseded decision "${record.title}" may still be described as current; terms found: ${hits.join(", ")}. Review whether ${file} reflects the superseding decision.`,
        });
      }
    }
  }
  return out;
}

export function summarize(findings) {
  const errors = findings.filter((finding) => finding.code.startsWith("E"));
  const warnings = findings.filter((finding) => finding.code.startsWith("W"));
  const stale = findings.filter((finding) => finding.code.startsWith("S"));
  return { errors, warnings, stale, ok: errors.length === 0 };
}

async function updateIndexLinks(notebookDir, renames) {
  if (renames.length === 0) return false;
  const indexPath = path.join(notebookDir, "index.md");
  let text;
  try {
    text = await readFile(indexPath, "utf8");
  } catch (error) {
    if (isMissing(error)) return false;
    throw new Error(`cannot read index.md: ${error.message}`);
  }

  const before = text;
  for (const { oldName, newName } of renames) {
    const oldHref = `decisions/${oldName}`;
    const newHref = `decisions/${newName}`;
    const links = scanInlineLinks(text);
    for (let index = links.length - 1; index >= 0; index -= 1) {
      const link = links[index];
      const normalized = normalizeLinkTarget(link.destination);
      if (!normalized || normalized.decoded !== oldHref) continue;
      const replacement = link.destination.replace(oldHref, newHref);
      text = `${text.slice(0, link.start)}${replacement}${text.slice(link.end)}`;
    }
  }
  if (text === before) return false;

  const temporary = `${indexPath}.drawbore-fix.tmp`;
  await writeFile(temporary, text);
  await rename(temporary, indexPath);
  return true;
}

export async function fixMechanical(notebookDir) {
  const decisionsDir = path.join(notebookDir, "decisions");
  let entries;
  try {
    entries = await readdir(decisionsDir, { withFileTypes: true });
  } catch (error) {
    if (isMissing(error)) return { fixed: [], changed: false };
    throw new Error(`cannot read ${decisionsDir}: ${error.message}`);
  }

  const files = entries
    .filter((entry) => entry.isFile() && DECISION_FILE.test(entry.name))
    .map((entry) => entry.name)
    .sort(byName);
  let nextId = files.reduce((highest, file) => {
    const id = Number(file.match(DECISION_FILE)?.[1] ?? 0);
    return Math.max(highest, id);
  }, 0) + 1;
  const nextAvailable = () => {
    const candidate = nextId;
    nextId += 1;
    return candidate;
  };

  const seen = new Map();
  const fixed = [];
  const renames = [];
  let changed = false;

  for (const file of files) {
    const full = path.join(decisionsDir, file);
    let text;
    try {
      text = await readFile(full, "utf8");
    } catch (error) {
      if (isMissing(error)) continue;
      throw new Error(`cannot read ${file}: ${error.message}`);
    }
    const fileMatch = file.match(DECISION_FILE);
    const before = text;

    const idMatch = frontMatter(text).match(FRONT_MATTER_ID);
    if (idMatch && Number(idMatch[1]) !== Number(fileMatch[1])) {
      text = text.replace(/^id:[ \t]*\d+[ \t]*$/m, `id: ${fileMatch[1].padStart(idMatch[1].length, "0")}`);
      fixed.push({ code: "E002", file, message: `aligned id to filename prefix ${fileMatch[1]}` });
    }

    const numId = Number(frontMatter(text).match(FRONT_MATTER_ID)?.[1] ?? fileMatch[1]);
    let finalName = file;
    if (seen.has(numId) && seen.get(numId) !== file) {
      const newId = nextAvailable();
      // Preserve the existing filename padding width, allocating above the
      // highest existing ID so retired decision IDs are never reused.
      const widths = files.map((name) => name.match(DECISION_FILE)?.[1].length ?? 0);
      const width = Math.max(fileMatch[1].length, ...widths);
      const padded = String(newId).padStart(width, "0");
      text = text.replace(/^id:[ \t]*\d+[ \t]*$/m, `id: ${padded}`);
      finalName = `${padded}-${file.slice(fileMatch[1].length + 1)}`;
      renames.push({ oldName: file, newName: finalName });
      fixed.push({ code: "E001", file, message: `renumbered duplicate id ${numId} to ${newId} (renamed to ${finalName})` });
    } else if (!seen.has(numId)) {
      seen.set(numId, file);
    }

    if (text !== before || finalName !== file) {
      if (finalName !== file) {
        await writeFile(path.join(decisionsDir, finalName), text);
        await rm(full);
      } else {
        await writeFile(full, text);
      }
      changed = true;
    }
  }
  if (await updateIndexLinks(notebookDir, renames)) changed = true;
  return { fixed, changed };
}