// Skill lifecycle: install, drift detection, removal, ownership. A skill is
// ours when its marker names our namespace or its bytes match what this
// package ships; anything else is reported and left alone unless --force.
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { packageRoot, skillMarkerFile } from "./constants.js";
import {
  assertDirectoryTarget,
  assertLocationContainment,
  assertPathContained,
  hashContents,
  isDirectory,
  isRecord,
  listFiles,
  pathType,
} from "./fs-utils.js";
import { readInstallMarker, readInstallState } from "./marker.js";

export class SkillConflictError extends Error {
  constructor(conflicts) {
    super(formatConflictMessage(conflicts));
    this.name = "SkillConflictError";
    this.conflicts = conflicts;
  }
}

export function skillsForLocation(packageData, location, fallback = packageData.skills) {
  const recorded = packageData.skillsByLocation?.[location];
  return Array.isArray(recorded) ? recorded : fallback;
}

export function formatConflictMessage(conflicts) {
  const lines = conflicts.map((conflict) =>
    conflict.reason === "skill-target-is-file"
      ? `- ${[conflict.location, "skills", conflict.skill].join("/")}: a file sits where the skill directory belongs`
      : `- ${[conflict.location, "skills", conflict.skill].join("/")}`,
  );
  return `Drawbore will not overwrite skills it does not own:\n${lines.join("\n")}\nRe-run with --force to replace them.`;
}

// A location counts as installed only when this package's skills are on disk
// there. Neither signal alone is enough: a skills directory can belong to other
// tools entirely, and a marker can outlive the directory it described — both
// would claim an install the developer cannot find.
export async function isLocationInstalled(root, location, packageData) {
  const destination = path.join(root, location, "skills");
  if (!(await isDirectory(destination))) return false;

  for (const skill of packageData.skills) {
    const marker = await readSkillMarker(path.join(destination, skill));
    if (isRecord(marker) && marker.namespace === packageData.namespace) return true;
  }

  // A marker-less install is ours while the bytes still match what was
  // recorded, the same rule removal follows.
  const { previousHashes, installNamespace } = await readInstallState(root, location);
  if (installNamespace === packageData.namespace) {
    for (const skill of packageData.skills) {
      if (await matchesRecordedHashes(path.join(destination, skill), skill, previousHashes)) return true;
    }
  }
  return false;
}

export async function installSkills(root, location, packageData, options = {}) {
  const locationDir = path.join(root, location);
  await assertLocationContainment(root, location);
  await assertDirectoryTarget(locationDir, `${location} in ${root}`);
  const destination = path.join(locationDir, "skills");
  await assertDirectoryTarget(destination, `${location}/skills`);
  await assertPathContained(root, destination, `${location}/skills`);
  await mkdir(destination, { recursive: true });

  const { previousHashes, installNamespace } = await readInstallState(root, location);
  const conflicts = await findConflicts(destination, location, packageData, previousHashes, installNamespace);

  if (conflicts.length > 0 && options.force !== true) {
    throw new SkillConflictError(conflicts);
  }

  const preserved = [];
  const replaced = [];
  const hashes = {};

  for (const skill of skillsForLocation(packageData, location)) {
    const source = path.join(packageRoot, "skills", skill);
    const target = path.join(destination, skill);
    await assertPathContained(root, target, `${location}/skills/${skill}`);
    const force = options.force === true;
    if (force) {
      const targetType = await pathType(target);
      if (targetType === "file") {
        await rm(target, { force: true });
      } else if (targetType === "directory" && await isForeignSkill(target, skill, packageData, previousHashes, installNamespace)) {
        await rm(target, { recursive: true, force: true });
      }
    }
    await copySkillDirectory(root, source, target, `skills/${skill}`, `${location}/skills/${skill}`, {
      preserved,
      replaced,
      hashes,
      previousHashes,
    });
    await writeSkillMarker(target, packageData.namespace, skill);
  }

  return { preserved, replaced, hashes, conflicts, dir: locationDir };
}

export async function findConflicts(destination, location, packageData, previousHashes, installNamespace) {
  const conflicts = [];
  for (const skill of skillsForLocation(packageData, location)) {
    const target = path.join(destination, skill);
    // A file where the skill directory belongs is a conflict `install` must report,
    // not a `mkdir` it crashes on after earlier skills already landed.
    if ((await pathType(target)) === "file") {
      conflicts.push({ location, skill, target, reason: "skill-target-is-file" });
      continue;
    }
    if (!(await isForeignSkill(target, skill, packageData, previousHashes, installNamespace))) continue;
    conflicts.push({ location, skill, target, reason: "foreign-skill" });
  }
  return conflicts;
}

// Validate every destination before the first write. A conflict in the second
// location must not leave the first one installed with no marker recording it:
// that state is indistinguishable from a hand copy and `update` refuses to
// touch it.
export async function preflightInstall(root, locations, packageData) {
  const conflicts = [];
  for (const location of locations) {
    const locationDir = path.join(root, location);
    await assertLocationContainment(root, location);
    await assertDirectoryTarget(locationDir, `${location} in ${root}`);
    const destination = path.join(locationDir, "skills");
    await assertDirectoryTarget(destination, `${location}/skills`);
    await assertPathContained(root, destination, `${location}/skills`);
    if (!(await isDirectory(destination))) continue;
    for (const skill of skillsForLocation(packageData, location)) {
      const target = path.join(destination, skill);
      await assertPathContained(root, target, `${location}/skills/${skill}`);
      if (await isDirectory(target)) {
        for (const file of await listFiles(target)) {
          await assertPathContained(root, path.join(target, ...file.split("/")), `${location}/skills/${skill}/${file}`);
        }
      }
    }
    const { previousHashes, installNamespace } = await readInstallState(root, location);
    conflicts.push(...(await findConflicts(destination, location, packageData, previousHashes, installNamespace)));
  }
  return conflicts;
}

// A skill is foreign when it exists and its content diverges from what this
// package ships, unless this installer or this namespace already owns it. A
// path whose type differs from the package's is a file/directory conflict the
// copy loop preserves, never foreign content to overwrite.
export async function isForeignSkill(target, skill, packageData, previousHashes, installNamespace) {
  if (!(await isDirectory(target))) return false;
  // One marker read serves both the namespace check and the foreign-marker
  // check below.
  const marker = await readSkillMarker(target);
  if (isRecord(marker) && marker.namespace === packageData.namespace) return false;
  if (isRecord(marker) && typeof marker.namespace === "string") return true;
  if (installNamespace === packageData.namespace && (await matchesRecordedHashes(target, skill, previousHashes))) {
    return false;
  }

  // `divergentFiles` is the single byte comparison; the "a directory where the
  // package has a file" case is the type exemption the copy loop preserves, so
  // it is excluded here rather than counted as divergence.
  return (await divergentFiles(target, skill, { typeMismatch: "ignore" })).length > 0;
}

// Drift is what a refresh would change, decidable from the tree alone:
//   missing  — the skill is not installed, so `update` would add it
//   foreign  — another package owns it, so `update` refuses without --force
//   conflict — a file sits where the skill directory belongs
//   modified — the bytes diverge from the package, so a refresh preserves them
// Marker-owned modifications are reported as `modified` rather than skipped:
// `--check` promises the install differs from the package, not that ownership
// changed.
export async function diffSkills(root, locations, packageData) {
  const drifts = [];
  for (const location of locations) {
    const destination = path.join(root, location, "skills");
    const { previousHashes, installNamespace } = await readInstallState(root, location);
    for (const skill of skillsForLocation(packageData, location)) {
      const target = path.join(destination, skill);
      const type = await pathType(target);
      if (type === null) {
        drifts.push({ location, skill, reason: "missing" });
        continue;
      }
      if (type !== "directory") {
        drifts.push({ location, skill, reason: "conflict" });
        continue;
      }
      if (await isForeignSkill(target, skill, packageData, previousHashes, installNamespace)) {
        drifts.push({ location, skill, reason: "foreign" });
        continue;
      }
      if (await differsFromPackage(target, skill)) drifts.push({ location, skill, reason: "modified" });
    }
  }
  return drifts;
}

// The same byte comparison isForeignSkill makes, minus its "a directory is a
// preserved conflict" exemption: `--check` reports what a refresh would leave
// standing, and a type mismatch is exactly that.
export async function differsFromPackage(target, skill) {
  return (await divergentFiles(target, skill)).length > 0;
}

// The divergent files of an installed skill: anything not byte-identical to the
// package, plus any file the package does not ship, except the ownership marker.
// `typeMismatch: "ignore"` keeps the foreign-skill rule that a directory where
// the package has a file is preserved, not counted; the drift report omits it
// because a type mismatch is exactly what `--check` promises to surface.
export async function divergentFiles(target, skill, { typeMismatch = "report" } = {}) {
  const source = path.join(packageRoot, "skills", skill);
  const packageFiles = await listFiles(source);
  const divergent = [];
  for (const file of packageFiles) {
    const targetPath = path.join(target, ...file.split("/"));
    if ((await pathType(targetPath)) !== "file") {
      if (typeMismatch === "report") divergent.push(file);
      continue;
    }
    if (!(await readFile(targetPath)).equals(await readFile(path.join(source, ...file.split("/"))))) {
      divergent.push(file);
    }
  }
  for (const file of await listFiles(target)) {
    if (file !== skillMarkerFile && !packageFiles.includes(file)) divergent.push(file);
  }
  return divergent;
}

// Remove the skills this install owns. Ownership follows installation exactly:
// a marker in this namespace, or recorded hashes that still match. Anything
// else is reported and left alone. A skill with any local modification is kept
// whole — deleting the pristine files around an edited one would leave a broken
// skill the harness still advertises.
export async function removeSkills(root, locations, packageData, options = {}) {
  const skills = options.skills ?? packageData.skills;
  const removed = [];
  const preserved = [];
  const foreign = [];
  const pruned = [];
  const dryRun = options.dryRun === true;

  for (const location of locations) {
    const base = path.join(root, location);
    await assertLocationContainment(root, location);
    const destination = path.join(base, "skills");
    await assertPathContained(root, destination, `${location}/skills`);
    if (!(await isDirectory(destination))) continue;
    const { previousHashes, installNamespace } = await readInstallState(root, location);
    const removedHere = new Set();

    for (const skill of skillsForLocation(packageData, location, skills)) {
      const target = path.join(destination, skill);
      const type = await pathType(target);
      const label = options.display ? options.display(location) : location;
      const display = `${label}/skills/${skill}`;
      if (type === null) continue;
      if (type !== "directory") {
        foreign.push(display);
        continue;
      }
      await assertPathContained(root, target, display);

      const marker = await readSkillMarker(target);
      let owned = false;
      if (isRecord(marker) && typeof marker.namespace === "string") {
        owned = marker.namespace === packageData.namespace;
      } else if (installNamespace === packageData.namespace) {
        owned = await matchesRecordedHashes(target, skill, previousHashes);
      }
      if (!owned) {
        foreign.push(display);
        continue;
      }

      if ((await divergentFiles(target, skill)).length > 0) {
        preserved.push(display);
        continue;
      }
      if (!dryRun) await rm(target, { recursive: true, force: true });
      removedHere.add(skill);
      removed.push(display);
    }

    if (dryRun) {
      const remainingSkills = (await readdir(destination)).filter((entry) => !removedHere.has(entry));
      if (remainingSkills.length === 0) {
        pruned.push(path.relative(root, destination).split(path.sep).join("/") || destination);
        const remainingBase = (await readdir(base)).filter((entry) => entry !== "skills");
        if (remainingBase.length === 0) {
          pruned.push(path.relative(root, base).split(path.sep).join("/") || base);
        }
      }
      continue;
    }
    for (const directory of [destination, base]) {
      if (!(await isDirectory(directory))) continue;
      if ((await readdir(directory)).length > 0) continue;
      await rm(directory, { recursive: true, force: true });
      pruned.push(path.relative(root, directory).split(path.sep).join("/") || directory);
    }
  }

  return { removed, preserved, foreign, pruned };
}

// An installed skill whose marker was deleted still belongs to us while its
// files hash-match what the install marker recorded.
export async function matchesRecordedHashes(target, skill, previousHashes) {
  const prefix = `skills/${skill}/`;
  const recorded = Object.keys(previousHashes).filter((key) => key.startsWith(prefix));
  if (recorded.length === 0) return false;
  const targetFiles = (await listFiles(target)).filter((file) => file !== skillMarkerFile);
  if (targetFiles.length !== recorded.length) return false;
  for (const key of recorded) {
    const relative = key.slice(prefix.length);
    if (!targetFiles.includes(relative)) return false;
    const contents = await readFile(path.join(target, ...relative.split("/")));
    if (hashContents(contents) !== previousHashes[key]) return false;
  }
  return true;
}

export async function readSkillMarker(target) {
  try {
    return JSON.parse(await readFile(path.join(target, skillMarkerFile), "utf8"));
  } catch {
    return null;
  }
}

export async function writeSkillMarker(target, namespace, skill) {
  await writeFile(
    path.join(target, skillMarkerFile),
    `${JSON.stringify({ namespace, skill }, null, 2)}\n`,
    "utf8",
  );
}

export async function copySkillDirectory(root, source, target, hashTarget, displayTarget, state) {
  await mkdir(target, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const sourcePath = path.join(source, entry.name);
    const targetPath = path.join(target, entry.name);
    const hashPath = `${hashTarget}/${entry.name}`;
    const displayPath = `${displayTarget}/${entry.name}`;
    await assertPathContained(root, targetPath, displayPath);

    if (entry.isDirectory()) {
      const existing = await pathType(targetPath);
      if (existing === "file") {
        state.preserved.push(displayPath);
        continue;
      }
      await mkdir(targetPath, { recursive: true });
      await copySkillDirectory(root, sourcePath, targetPath, hashPath, displayPath, state);
      continue;
    }

    const existing = await pathType(targetPath);
    if (existing === "directory") {
      state.preserved.push(displayPath);
      continue;
    }

    const sourceContents = await readFile(sourcePath);
    const sourceHash = hashContents(sourceContents);

    if (existing === "file") {
      const targetContents = await readFile(targetPath);
      if (sourceContents.equals(targetContents)) {
        state.hashes[hashPath] = sourceHash;
        continue;
      }

      const targetHash = hashContents(targetContents);
      const previousHash = state.previousHashes[hashPath];
      const isUnmodifiedPackageFile = previousHash !== undefined && targetHash === previousHash;
      if (!isUnmodifiedPackageFile) {
        state.preserved.push(displayPath);
        if (previousHash !== undefined) state.hashes[hashPath] = previousHash;
        continue;
      }
      state.replaced.push(displayPath);
    }
    await copyFile(sourcePath, targetPath);
    state.hashes[hashPath] = sourceHash;
  }
}

