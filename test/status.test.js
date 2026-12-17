import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const cli = path.resolve("bin/drawbore.js");
const packageVersion = JSON.parse(await readFile("package.json", "utf8")).version;

async function repo() {
  const root = await mkdtemp(path.join(os.tmpdir(), "drawbore-status-"));
  await mkdir(path.join(root, ".git"));
  return root;
}

function run(root, args) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    encoding: "utf8",
    timeout: 60_000,
  });
}

async function installed(root) {
  const result = run(root, ["install", "--location", ".agents", "--notebook", "--instruction", "AGENTS.md", "--yes"]);
  assert.equal(result.status, 0, result.stderr);
}

async function writeCache(root, latestVersion, checkedAt = new Date().toISOString()) {
  await writeFile(
    path.join(root, ".drawbore-update-check.json"),
    `${JSON.stringify({ checkedAt, latestVersion }, null, 2)}\n`,
  );
}

test("status --json --offline reports the installed version without a registry check", async () => {
  const root = await repo();
  try {
    await installed(root);
    const result = run(root, ["status", "--json", "--offline"]);

    assert.equal(result.status, 0, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.installedVersion, packageVersion);
    assert.equal(payload.latestVersion, null);
    assert.equal(payload.updateAvailable, null);
    assert.equal(payload.outdated, false);
    assert.equal(payload.drifted, false);
    assert.equal(payload.registry, "unknown");
    assert.deepEqual(payload.skillDrift, []);
    assert.deepEqual(payload.instructionDrift, []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("status --json reports an outdated install from a fresh cache", async () => {
  const root = await repo();
  try {
    await installed(root);
    await writeCache(root, "99.0.0");
    const result = run(root, ["status", "--json"]);

    assert.equal(result.status, 1, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.latestVersion, "99.0.0");
    assert.equal(payload.updateAvailable, true);
    assert.equal(payload.outdated, true);
    assert.equal(payload.registry, "cache");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("status --json reports a current install from a fresh cache", async () => {
  const root = await repo();
  try {
    await installed(root);
    await writeCache(root, packageVersion);
    const result = run(root, ["status", "--json"]);

    assert.equal(result.status, 0, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.updateAvailable, false);
    assert.equal(payload.outdated, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("status reports skill drift", async () => {
  const root = await repo();
  try {
    await installed(root);
    await writeFile(path.join(root, ".agents", "skills", "recall", "SKILL.md"), "# Local customization\n");
    const result = run(root, ["status", "--json", "--offline"]);

    assert.equal(result.status, 1, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.drifted, true);
    assert.ok(payload.skillDrift.some((drift) => drift.skill === "recall" && drift.reason === "modified"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("status reports instruction-block drift", async () => {
  const root = await repo();
  try {
    await installed(root);
    const instructionPath = path.join(root, "AGENTS.md");
    const text = await readFile(instructionPath, "utf8");
    await writeFile(instructionPath, text.replace("## Drawbore", "## Drawbore changed"));
    const result = run(root, ["status", "--json", "--offline"]);

    assert.equal(result.status, 1, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.equal(payload.drifted, true);
    assert.deepEqual(payload.instructionDrift, [{ file: "AGENTS.md", reason: "modified" }]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("status reports malformed instruction markers", async () => {
  const root = await repo();
  try {
    await installed(root);
    await writeFile(path.join(root, "AGENTS.md"), "# Rules\n\n<!-- drawbore:end -->\nkeep me\n");
    const result = run(root, ["status", "--json", "--offline"]);

    assert.equal(result.status, 1, result.stderr);
    const payload = JSON.parse(result.stdout);
    assert.deepEqual(payload.instructionDrift, [{ file: "AGENTS.md", reason: "malformed" }]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("status is read-only and does not modify the install marker", async () => {
  const root = await repo();
  try {
    await installed(root);
    const markerPath = path.join(root, ".drawbore-install.json");
    const before = await readFile(markerPath, "utf8");
    const result = run(root, ["status", "--json", "--offline"]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readFile(markerPath, "utf8"), before);
    await assert.rejects(readFile(path.join(root, ".drawbore-update-check.json"), "utf8"), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("status reports a missing install", async () => {
  const root = await repo();
  try {
    const result = run(root, ["status", "--json", "--offline"]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No existing Drawbore install found/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("status help and unknown options", async () => {
  const root = await repo();
  try {
    const help = run(root, ["status", "--help"]);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /drawbore status \[--json\] \[--offline\]/);

    const unknown = run(root, ["status", "--bogus"]);
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /Unknown option for status: --bogus/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("install --no-notebook adds the update cache ignore rule", async () => {
  const root = await repo();
  try {
    const result = run(root, ["install", "--location", ".agents", "--no-notebook", "--no-instruction", "--yes"]);
    assert.equal(result.status, 0, result.stderr);
    const gitignore = await readFile(path.join(root, ".gitignore"), "utf8");
    assert.match(gitignore, /^\.drawbore-update-check\.json$/m);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("update adds the update cache ignore rule to an existing install", async () => {
  const root = await repo();
  try {
    await installed(root);
    const gitignorePath = path.join(root, ".gitignore");
    const withoutRule = (await readFile(gitignorePath, "utf8")).replace(/^\.drawbore-update-check\.json\r?\n?/m, "");
    await writeFile(gitignorePath, withoutRule);

    const result = run(root, ["update"]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(await readFile(gitignorePath, "utf8"), /^\.drawbore-update-check\.json$/m);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("update refuses to downgrade a newer marker unless --allow-downgrade is passed", async () => {
  const root = await repo();
  try {
    await installed(root);
    const markerPath = path.join(root, ".drawbore-install.json");
    const marker = JSON.parse(await readFile(markerPath, "utf8"));
    marker.version = "99.0.0";
    await writeFile(markerPath, `${JSON.stringify(marker, null, 2)}\n`);

    const refused = run(root, ["update"]);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /refusing to downgrade/);

    const allowed = run(root, ["update", "--allow-downgrade"]);
    assert.equal(allowed.status, 0, allowed.stderr);
    assert.equal(JSON.parse(await readFile(markerPath, "utf8")).version, packageVersion);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("uninstall removes the update check cache", async () => {
  const root = await repo();
  try {
    await installed(root);
    await writeCache(root, "0.18.0");
    const result = run(root, ["uninstall"]);
    assert.equal(result.status, 0, result.stderr);
    await assert.rejects(readFile(path.join(root, ".drawbore-update-check.json"), "utf8"), { code: "ENOENT" });
    await assert.rejects(readFile(path.join(root, ".gitignore"), "utf8"), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
