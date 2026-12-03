import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

// This repository dogfoods Drawbore: `.drawbore-install.json` records the
// install of the working tree. Bumping package.json without refreshing it
// leaves a marker that claims the previous version, which is invisible in the
// diff and wrong for anyone reading the repo. The check runs only when the
// marker exists, so deleting the local install does not fail the suite.
const markerPath = ".drawbore-install.json";

async function exists(path) {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

test("the dogfooded install marker matches the package version", async () => {
  if (!(await exists(markerPath))) return;

  const pkg = JSON.parse(await readFile("package.json", "utf8"));
  const marker = JSON.parse(await readFile(markerPath, "utf8"));

  assert.equal(
    marker.version,
    pkg.version,
    `installed ${marker.version}, package ${pkg.version} — run \`node bin/drawbore.js update\` after bumping`,
  );
});

// The same dogfooded install ships a copy of every skill under `.omp/skills/`.
// Nothing else fails when someone edits `skills/` without re-running
// `node bin/drawbore.js update`, so compare the two trees here. `.drawbore-skill.json`
// markers are install metadata, not package content, and are ignored.
const SKILLS_SRC = "skills";
const SKILLS_INSTALLED = path.join(".omp", "skills");
const INSTALL_METADATA = new Set([".drawbore-skill.json"]);

async function skillFiles(root) {
  const out = new Map();
  async function walk(dir, prefix) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(path.join(dir, entry.name), rel);
      } else if (entry.isFile() && !INSTALL_METADATA.has(entry.name)) {
        out.set(rel, await readFile(path.join(dir, entry.name)));
      }
    }
  }
  await walk(root, "");
  return out;
}

test("the dogfooded install matches the shipped skills", async () => {
  let installedEntries = null;
  try {
    installedEntries = await readdir(SKILLS_INSTALLED);
  } catch {
    // No local dogfooded install (CI without the self-install) — nothing to compare.
    return;
  }
  if (installedEntries.length === 0) return;
  const source = await skillFiles(SKILLS_SRC);
  const installed = await skillFiles(SKILLS_INSTALLED);

  const missing = [...source.keys()].filter((name) => !installed.has(name));
  const extra = [...installed.keys()].filter((name) => !source.has(name));
  const changed = [...source.keys()].filter(
    (name) => installed.has(name) && !source.get(name).equals(installed.get(name)),
  );

  assert.deepEqual(
    { missing, extra, changed },
    { missing: [], extra: [], changed: [] },
    "`.omp/skills/` is stale — run `node bin/drawbore.js update` and commit the result",
  );
});