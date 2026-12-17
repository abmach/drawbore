// Low-level filesystem helpers shared by the marker, skills, and instruction
// modules. Nothing here knows about Drawbore's domain; keep it that way.
import { createHash } from "node:crypto";
import { access, lstat, readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";

export function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function hashContents(contents) {
  return createHash("sha256").update(contents).digest("hex");
}

// A file is CRLF when most of its newlines are; an empty file is LF.
export function lineEnding(text) {
  const total = (text.match(/\n/g) ?? []).length;
  const crlf = (text.match(/\r\n/g) ?? []).length;
  return crlf * 2 > total ? "\r\n" : "\n";
}

export async function pathType(target) {
  try {
    const stats = await stat(target);
    return stats.isDirectory() ? "directory" : "file";
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function isDirectory(target) {
  return (await pathType(target)) === "directory";
}

export async function exists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

// Resolve the existing part of a path and append the missing tail. Returns
// null when an existing component cannot be resolved — a broken symlink or a
// symlink loop. Such a path has no canonical target, and writing through it
// would create the missing target wherever the link points, so it is refused
// rather than treated as an ordinary missing child.
export async function canonicalizeExistingPath(target) {
  const parts = [];
  let current = path.resolve(target);
  while (true) {
    try {
      await lstat(current);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      const parent = path.dirname(current);
      if (parent === current) return path.resolve(target);
      parts.push(path.basename(current));
      current = parent;
      continue;
    }
    try {
      const resolved = await realpath(current);
      return path.join(resolved, ...parts.reverse());
    } catch {
      return null;
    }
  }
}

export async function listFiles(root) {
  const files = [];
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(absolute);
      } else {
        files.push(path.relative(root, absolute).split(path.sep).join("/"));
      }
    }
  }
  await walk(root);
  return files;
}

export class InstallTargetError extends Error {
  constructor(message) {
    super(message);
    this.name = "InstallTargetError";
  }
}

// Harness locations are mutable destinations, so the same canonical rule that
// protects instruction files applies here: a location or an existing ancestor
// that resolves outside the project is refused before a write or removal.
export async function assertLocationContainment(root, location) {
  const destination = path.resolve(root, location);
  const canonicalRoot = await realpath(root);
  const canonical = await canonicalizeExistingPath(destination);
  if (canonical === null) {
    throw new InstallTargetError(`Cannot install into ${location}: path cannot be resolved`);
  }
  const relative = path.relative(canonicalRoot, canonical);
  if (relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)) return destination;
  throw new InstallTargetError(`Cannot install into ${location}: path resolves outside the project`);
}
// The location check above is necessary but not sufficient: a symlink below
// the location (a skill subdirectory, a nested reference directory, the
// notebook directory itself) can still resolve outside the project, and every
// write or removal through it would land wherever the link points. Callers
// assert each mutable destination with this before touching it.
export async function assertPathContained(root, target, label) {
  const canonicalRoot = await realpath(root);
  const canonical = await canonicalizeExistingPath(target);
  if (canonical === null) {
    throw new InstallTargetError(`Cannot write ${label}: path cannot be resolved`);
  }
  const relative = path.relative(canonicalRoot, canonical);
  if (relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)) return target;
  throw new InstallTargetError(`Cannot write ${label}: path resolves outside the project`);
}

// A destination the installer cannot use is the user's tree, not a bug: the CLI
// prints the message and exits 1. Throwing a plain `Error` here made the CLI
// sniff message prefixes to tell the two apart.
export async function assertDirectoryTarget(target, label) {
  const type = await pathType(target);
  if (type === "file") throw new InstallTargetError(`Cannot install into ${label}: ${target} exists as a file`);
}

export async function assertFileTarget(target, label) {
  const type = await pathType(target);
  if (type === "directory") throw new InstallTargetError(`Cannot write ${label}: path is a directory`);
}

