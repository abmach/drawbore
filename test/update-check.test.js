import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  compareVersions,
  fetchLatestCompatibleVersion,
  readUpdateCheckCache,
  removeUpdateCheckCache,
  resolveLatestVersion,
  satisfiesRange,
  UPDATE_CHECK_TTL_MS,
  writeUpdateCheckCache,
} from "../lib/update-check.js";

const NOW = Date.parse("2026-12-17T12:00:00.000Z");

function fakeFetch(versions) {
  return async () => ({
    ok: true,
    json: async () => ({ versions }),
  });
}

test("compareVersions orders semantic versions and rejects invalid input", () => {
  assert.equal(compareVersions("0.18.0", "0.17.0"), 1);
  assert.equal(compareVersions("0.17.0", "0.17.0"), 0);
  assert.equal(compareVersions("0.16.9", "0.17.0"), -1);
  assert.equal(compareVersions("not-a-version", "0.17.0"), null);
});

test("satisfiesRange handles the Drawbore engines range", () => {
  const range = "^22.22.2 || ^24.15.0 || >=26.0.0";
  assert.equal(satisfiesRange("22.22.2", range), true);
  assert.equal(satisfiesRange("24.15.0", range), true);
  assert.equal(satisfiesRange("26.0.0", range), true);
  assert.equal(satisfiesRange("23.0.0", range), false);
  assert.equal(satisfiesRange("24.14.0", range), false);
  assert.equal(satisfiesRange("25.0.0", range), false);
  assert.equal(satisfiesRange("22.22.1", range), false);
});

test("fetchLatestCompatibleVersion picks the highest engine-compatible version", async () => {
  const versions = {
    "0.17.0": { engines: { node: "^22.22.2 || ^24.15.0 || >=26.0.0" } },
    "0.18.0": { engines: { node: "^22.22.2 || ^24.15.0 || >=26.0.0" } },
    "0.19.0": { engines: { node: ">=24.15.0" } },
    "0.20.0": { engines: { node: ">=26.0.0" } },
  };
  const fetchImpl = fakeFetch(versions);
  assert.equal(await fetchLatestCompatibleVersion({ fetchImpl, nodeVersion: "22.22.2" }), "0.18.0");
  assert.equal(await fetchLatestCompatibleVersion({ fetchImpl, nodeVersion: "24.15.0" }), "0.19.0");
  assert.equal(await fetchLatestCompatibleVersion({ fetchImpl, nodeVersion: "26.0.0" }), "0.20.0");
});

test("resolveLatestVersion reuses a fresh cache without fetching", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "drawbore-update-check-"));
  try {
    await writeUpdateCheckCache(root, "0.18.0", new Date(NOW - 60_000).toISOString());
    const result = await resolveLatestVersion(root, {
      now: NOW,
      fetchImpl: async () => {
        throw new Error("fresh cache must not fetch");
      },
    });
    assert.equal(result.source, "cache");
    assert.equal(result.latestVersion, "0.18.0");
    assert.equal(result.cache.fresh, true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("resolveLatestVersion refreshes an expired cache and writes the new result", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "drawbore-update-check-"));
  try {
    await writeUpdateCheckCache(root, "0.17.0", new Date(NOW - UPDATE_CHECK_TTL_MS - 1).toISOString());
    const result = await resolveLatestVersion(root, {
      now: NOW,
      fetchImpl: fakeFetch({
        "0.18.0": { engines: { node: "^22.22.2 || ^24.15.0 || >=26.0.0" } },
      }),
      nodeVersion: "22.22.2",
    });
    assert.equal(result.source, "network");
    assert.equal(result.latestVersion, "0.18.0");
    const cache = await readUpdateCheckCache(root);
    assert.equal(cache.latestVersion, "0.18.0");
    assert.equal(cache.checkedAt, new Date(NOW).toISOString());
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("resolveLatestVersion reports offline and unknown without blocking", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "drawbore-update-check-"));
  try {
    const offline = await resolveLatestVersion(root, { offline: true, now: NOW });
    assert.equal(offline.source, "unknown");
    assert.equal(offline.latestVersion, null);

    const unknown = await resolveLatestVersion(root, {
      now: NOW,
      fetchImpl: async () => {
        throw new Error("network down");
      },
    });
    assert.equal(unknown.source, "unknown");
    assert.equal(unknown.latestVersion, null);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("resolveLatestVersion can skip writing the cache", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "drawbore-update-check-"));
  try {
    const result = await resolveLatestVersion(root, {
      now: NOW,
      writeCache: false,
      fetchImpl: fakeFetch({
        "0.18.0": { engines: { node: "^22.22.2 || ^24.15.0 || >=26.0.0" } },
      }),
      nodeVersion: "22.22.2",
    });
    assert.equal(result.source, "network");
    await assert.rejects(readFile(path.join(root, ".drawbore-update-check.json"), "utf8"), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("removeUpdateCheckCache removes the cache file", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "drawbore-update-check-"));
  try {
    await writeUpdateCheckCache(root, "0.18.0", new Date(NOW).toISOString());
    await removeUpdateCheckCache(root);
    await assert.rejects(readFile(path.join(root, ".drawbore-update-check.json"), "utf8"), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
