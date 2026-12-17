// Latest-version lookup and the ignored root cache used by `drawbore status`.
// The registry check is read-only; the cache is best-effort and never blocks a
// status report.
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { updateCheckCacheFile } from "./constants.js";

export const UPDATE_CHECK_TTL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_REGISTRY_URL = "https://registry.npmjs.org/drawbore";
const DEFAULT_TIMEOUT_MS = 5000;

export function parseVersion(version) {
  const match = String(version).trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

function compareParsed(left, right) {
  for (const key of ["major", "minor", "patch"]) {
    if (left[key] !== right[key]) return left[key] < right[key] ? -1 : 1;
  }
  return 0;
}

export function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) return null;
  return compareParsed(a, b);
}

function parseComparator(token) {
  const match = token.match(/^(>=|<=|>|<|=|\^|~)?\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/);
  if (!match) return null;
  return {
    op: match[1] ?? "=",
    version: {
      major: Number(match[2]),
      minor: match[3] === undefined ? 0 : Number(match[3]),
      patch: match[4] === undefined ? 0 : Number(match[4]),
    },
  };
}

function satisfiesComparator(version, comparator) {
  const cmp = compareParsed(version, comparator.version);
  switch (comparator.op) {
    case ">=":
      return cmp >= 0;
    case ">":
      return cmp > 0;
    case "<=":
      return cmp <= 0;
    case "<":
      return cmp < 0;
    case "=":
      return cmp === 0;
    case "^": {
      if (cmp < 0) return false;
      const { major, minor, patch } = comparator.version;
      if (major > 0) return version.major === major;
      if (minor > 0) return version.major === 0 && version.minor === minor;
      return version.major === 0 && version.minor === 0 && version.patch === patch;
    }
    case "~":
      if (cmp < 0) return false;
      return version.major === comparator.version.major && version.minor === comparator.version.minor;
    default:
      return false;
  }
}

// Supports the range shapes used by package `engines` fields: `||`
// alternatives, whitespace-separated comparators, `^`, `~`, and `*`.
export function satisfiesRange(version, range) {
  const parsed = parseVersion(version);
  if (!parsed) return false;
  for (const alternative of String(range).split("||")) {
    const tokens = alternative.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    if (tokens.length === 1 && tokens[0] === "*") return true;
    const comparators = tokens.map(parseComparator);
    if (comparators.some((comparator) => comparator === null)) continue;
    if (comparators.every((comparator) => satisfiesComparator(parsed, comparator))) return true;
  }
  return false;
}

function cachePath(root) {
  return path.join(root, updateCheckCacheFile);
}

export async function readUpdateCheckCache(root) {
  let text;
  try {
    text = await readFile(cachePath(root), "utf8");
  } catch {
    return null;
  }
  try {
    const cache = JSON.parse(text);
    if (typeof cache?.checkedAt !== "string" || typeof cache?.latestVersion !== "string") return null;
    if (Number.isNaN(Date.parse(cache.checkedAt)) || parseVersion(cache.latestVersion) === null) return null;
    return { checkedAt: cache.checkedAt, latestVersion: cache.latestVersion };
  } catch {
    return null;
  }
}

export function isUpdateCheckCacheFresh(cache, now = Date.now()) {
  if (!cache) return false;
  return now - Date.parse(cache.checkedAt) < UPDATE_CHECK_TTL_MS;
}

export async function writeUpdateCheckCache(root, latestVersion, checkedAt = new Date().toISOString()) {
  await writeFile(
    cachePath(root),
    `${JSON.stringify({ checkedAt, latestVersion }, null, 2)}\n`,
    "utf8",
  );
}

export async function removeUpdateCheckCache(root) {
  await rm(cachePath(root), { force: true });
}

export async function fetchLatestCompatibleVersion({
  fetchImpl = fetch,
  nodeVersion = process.versions.node,
  registryUrl = DEFAULT_REGISTRY_URL,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const response = await fetchImpl(registryUrl, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`registry responded ${response.status}`);
  const metadata = await response.json();
  const versions = metadata?.versions;
  if (!versions || typeof versions !== "object") throw new Error("registry metadata has no versions");
  const candidates = Object.keys(versions)
    .filter((version) => parseVersion(version) !== null)
    .sort((left, right) => compareVersions(right, left));
  for (const version of candidates) {
    const engines = versions[version]?.engines?.node;
    if (typeof engines !== "string" || satisfiesRange(nodeVersion, engines)) return version;
  }
  throw new Error("no engine-compatible drawbore version found");
}

export async function resolveLatestVersion(root, {
  offline = false,
  fetchImpl = fetch,
  nodeVersion = process.versions.node,
  registryUrl = DEFAULT_REGISTRY_URL,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  now = Date.now(),
  writeCache = true,
} = {}) {
  const cache = await readUpdateCheckCache(root);
  const cacheInfo = cache
    ? {
        checkedAt: cache.checkedAt,
        ageSeconds: Math.max(0, Math.floor((now - Date.parse(cache.checkedAt)) / 1000)),
        fresh: isUpdateCheckCacheFresh(cache, now),
      }
    : null;

  if (cache && cacheInfo.fresh) {
    return { latestVersion: cache.latestVersion, source: "cache", cache: cacheInfo };
  }
  if (offline) {
    return { latestVersion: null, source: "unknown", cache: cacheInfo };
  }

  try {
    const latestVersion = await fetchLatestCompatibleVersion({ fetchImpl, nodeVersion, registryUrl, timeoutMs });
    let nextCache = cacheInfo;
    if (writeCache) {
      const checkedAt = new Date(now).toISOString();
      try {
        await writeUpdateCheckCache(root, latestVersion, checkedAt);
        nextCache = { checkedAt, ageSeconds: 0, fresh: true };
      } catch {
        // Cache writes are best-effort; the network result still stands.
      }
    }
    return { latestVersion, source: "network", cache: nextCache };
  } catch {
    return { latestVersion: null, source: "unknown", cache: cacheInfo };
  }
}
