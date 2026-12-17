// The install marker (`.drawbore-install.json`) is repository-tracked and
// hand-editable, so every read validates: locations against the documented
// set, instructions against canonical containment inside the project, skills
// against the package's current skill set. Writes merge with what is on disk.
import { readFile, realpath, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  installMarkerFile,
  isSupportedLocation,
  supportedInstructionFiles,
  supportedInstructionSet,
  supportedLocations,
} from "./constants.js";
import { assertFileTarget, assertPathContained, canonicalizeExistingPath, isRecord, pathType } from "./fs-utils.js";

export class MarkerError extends Error {
  constructor(message) {
    super(message);
    this.name = "MarkerError";
  }
}

// The marker is repository-tracked and hand-editable. `locations` are checked
// against the documented set, `instructions` against containment inside the
// project: `../outside/AGENTS.md` otherwise becomes a write target on `update`
// and a delete target on `uninstall`, outside the tree the developer is in.
export function readMarkerLocations(marker) {
  const recorded = Array.isArray(marker.locations) ? marker.locations : [];
  const allowed = Object.keys(supportedLocations);
  const invalid = recorded.filter((location) => !isSupportedLocation(location));
  if (invalid.length > 0) {
    throw new MarkerError(
      `Install marker lists unsupported location(s): ${invalid.join(", ")}. Supported: ${allowed.join(", ")}. Fix the marker or run \`drawbore install\`.`,
    );
  }
  return [...new Set(recorded)];
}

export function assertMarkerInstruction(root, instructionFile) {
  if (typeof instructionFile !== "string" || instructionFile.length === 0) {
    throw new MarkerError("Install marker lists an empty instruction file. Fix the marker or run `drawbore install`.");
  }
  const destination = path.resolve(root, instructionFile);
  const relative = path.relative(root, destination);
  if (relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)) return destination;
  throw new MarkerError(
    `Install marker lists instruction file outside the project: ${instructionFile}. Fix the marker or run \`drawbore install\`.`,
  );
}

// Lexical containment is not enough: an in-project path can be a symlink to a
// file outside the project. Resolve the existing ancestors and the destination
// themselves, then require the canonical target to remain inside the canonical
// project root. A missing destination is allowed because install creates it; its
// existing ancestors still have to stay inside the root.
export async function assertCanonicalInstruction(root, instructionFile) {
  const destination = assertMarkerInstruction(root, instructionFile);
  const canonicalRoot = await realpath(root);
  const canonical = await canonicalizeExistingPath(destination);
  if (canonical === null) {
    throw new MarkerError(
      `Install marker lists instruction file that cannot be resolved: ${instructionFile}. Fix the marker or run \`drawbore install\`.`,
    );
  }
  const relative = path.relative(canonicalRoot, canonical);
  if (relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)) {
    if (!supportedInstructionSet.has(instructionFile)) {
      throw new MarkerError(
        `Install marker lists unsupported instruction file: ${instructionFile}. Supported: ${supportedInstructionFiles.join(", ")}. Fix the marker or run \`drawbore install\`.`,
      );
    }
    return destination;
  }
  throw new MarkerError(
    `Install marker lists instruction file outside the project: ${instructionFile}. Fix the marker or run \`drawbore install\`.`,
  );
}

export async function assertMarkerInstructions(root, marker) {
  const recorded = Array.isArray(marker.instructions) ? marker.instructions : [];
  const files = [];
  for (const instructionFile of recorded) {
    const destination = await assertCanonicalInstruction(root, instructionFile);
    if ((await pathType(destination)) === "directory") {
      throw new MarkerError(`Install marker lists instruction file that is a directory: ${instructionFile}`);
    }
    if (!files.includes(instructionFile)) files.push(instructionFile);
  }
  return files;
}

export function assertMarkerSkills(marker, availableSkills) {
  const allowed = new Set(availableSkills);
  const recorded = [];
  const globalSkills = Array.isArray(marker.skills) ? marker.skills : [];
  for (const skill of globalSkills) {
    if (typeof skill !== "string" || !allowed.has(skill)) {
      throw new MarkerError(`Install marker lists unsupported skill: ${String(skill)}. Fix the marker or run \`drawbore install\`.`);
    }
    recorded.push(skill);
  }

  if (marker.skillsByLocation !== undefined) {
    if (!isRecord(marker.skillsByLocation)) {
      throw new MarkerError("Install marker has an invalid skillsByLocation value. Fix the marker or run `drawbore install`.");
    }
    for (const [location, skills] of Object.entries(marker.skillsByLocation)) {
      if (!Array.isArray(skills)) {
        throw new MarkerError(`Install marker lists invalid skills for ${location}. Fix the marker or run \`drawbore install\`.`);
      }
      for (const skill of skills) {
        if (typeof skill !== "string" || !allowed.has(skill)) {
          throw new MarkerError(`Install marker lists unsupported skill for ${location}: ${String(skill)}. Fix the marker or run \`drawbore install\`.`);
        }
      }
    }
  }
  return recorded;
}

export function assertMarkerSkillSelection(marker) {
  if (marker.skillSelectionByLocation === undefined) return;
  if (!isRecord(marker.skillSelectionByLocation)) {
    throw new MarkerError("Install marker has an invalid skillSelectionByLocation value. Fix the marker or run `drawbore install`.");
  }
  const locations = new Set(readMarkerLocations(marker));
  for (const [location, mode] of Object.entries(marker.skillSelectionByLocation)) {
    if (!isSupportedLocation(location)) {
      throw new MarkerError(`Install marker lists unsupported skill selection location: ${location}. Fix the marker or run \`drawbore install\`.`);
    }
    if (!locations.has(location)) {
      throw new MarkerError(`Install marker lists skill selection for an uninstalled location: ${location}. Fix the marker or run \`drawbore install\`.`);
    }
    if (mode !== "full" && mode !== "subset") {
      throw new MarkerError(`Install marker lists invalid skill selection mode for ${location}: ${String(mode)}. Fix the marker or run \`drawbore install\`.`);
    }
  }
}

export function resolveUpdateSelection(marker, packageData) {
  const recordedGlobal = Array.isArray(marker.skills) ? marker.skills : [];
  const recordedModes = isRecord(marker.skillSelectionByLocation)
    ? marker.skillSelectionByLocation
    : {};
  const skillsByLocation = {};
  const resolvedModes = {};

  for (const location of readMarkerLocations(marker)) {
    const recorded = Array.isArray(marker.skillsByLocation?.[location])
      ? marker.skillsByLocation[location]
      : recordedGlobal;
    const mode = recordedModes[location] === "full"
      ? "full"
      : "subset";
    resolvedModes[location] = mode;
    skillsByLocation[location] = mode === "full"
      ? [...packageData.skills]
      : recorded.filter((skill) => packageData.skills.includes(skill));
  }

  const skills = [...new Set(Object.values(skillsByLocation).flat())];
  return {
    ...packageData,
    skills,
    skillsByLocation,
    skillSelectionByLocation: resolvedModes,
  };
}

export async function readInstallState(root, location) {
  return {
    previousHashes: await readInstalledSkillHashes(root, location),
    installNamespace: await readInstallNamespace(root),
  };
}

export async function readInstallNamespace(root) {
  const marker = await readInstallMarker(root);
  return typeof marker.namespace === "string" ? marker.namespace : null;
}

export async function readInstalledSkillHashes(root, location) {
  const marker = await readInstallMarker(root);
  return sanitizeHashes(marker.skillHashes?.[location]);
}

export async function readInstallMarker(root) {
  let text;
  try {
    text = await readFile(path.join(root, installMarkerFile), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw new MarkerError(`Cannot read install marker ${installMarkerFile}: ${error.message}`);
  }
  try {
    const marker = JSON.parse(text);
    if (!isRecord(marker)) throw new Error("marker must be a JSON object");
    return marker;
  } catch (error) {
    throw new MarkerError(`Install marker ${installMarkerFile} is malformed: ${error.message}`);
  }
}

export async function removeInstallMarker(root) {
  const destination = path.join(root, installMarkerFile);
  if ((await pathType(destination)) === null) return false;
  await rm(destination, { force: true });
  return true;
}

export async function preflightInstallMarker(root) {
  const destination = path.join(root, installMarkerFile);
  await assertFileTarget(destination, installMarkerFile);
  await assertPathContained(root, destination, installMarkerFile);
}

export async function writeInstallMarker(
  root,
  packageData,
  selectedLocations,
  notebook,
  instructionFiles,
  skillHashes = {},
  existedBefore,
  existingMarker = null,
) {
  const destination = path.join(root, installMarkerFile);
  const existing = existingMarker ?? await readInstallMarker(root);
  const locations = [...new Set([...stringArray(existing.locations), ...selectedLocations])];
  const instructions = [...new Set([...stringArray(existing.instructions), ...instructionFiles])];
  const skills = [...new Set([...stringArray(existing.skills), ...packageData.skills])];
  const skillsByLocation = mergeSkillsByLocation(existing.skillsByLocation, selectedLocations, packageData);
  const selectionModes = mergeSkillSelectionModes(
    existing.skillSelectionByLocation,
    selectedLocations,
    packageData.skillSelectionByLocation,
  );
  // A legacy marker has no ownership record; `update` must keep that unknown
  // state rather than writing an empty list that `uninstall` reads as "created
  // by Drawbore".
  const hasExistedBefore = Array.isArray(existing.existedBefore) || Array.isArray(existedBefore);
  const existedBeforeFiles = hasExistedBefore
    ? [...new Set([...stringArray(existing.existedBefore), ...stringArray(existedBefore)])].filter((file) => instructions.includes(file))
    : undefined;
  const payload = {
    version: packageData.version,
    installedAt: new Date().toISOString(),
    namespace: packageData.namespace,
    skills,
    locations,
    notebook: typeof notebook === "string" ? notebook : typeof existing.notebook === "string" ? existing.notebook : null,
    instructions,
    // A file the developer already had keeps its content on uninstall; one the
    // installer created is removed with its block. Without this the marker
    // cannot tell the two apart, and `uninstall` deleted the developer's file.
    ...(hasExistedBefore ? { existedBefore: existedBeforeFiles } : {}),
    skillsByLocation,
    skillSelectionByLocation: selectionModes,
    skillHashes: mergeSkillHashes(existing.skillHashes, skillHashes),
  };
  await writeFile(destination, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

export function stringArray(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

// Each location keeps the skill set it was installed with. A refresh passes
// the recorded per-location sets back through `packageData.skillsByLocation`,
// so unioning the global skill list here would widen a restricted location.
export function mergeSkillsByLocation(existing, locations, packageData) {
  const merged = {};
  for (const [location, recorded] of Object.entries(existing ?? {})) {
    if (Array.isArray(recorded)) merged[location] = [...new Set(recorded)];
  }
  for (const location of locations) {
    const recorded = packageData.skillsByLocation?.[location];
    const selected = Array.isArray(recorded) ? recorded : packageData.skills;
    merged[location] = [...new Set([...(merged[location] ?? []), ...selected])];
  }
  return merged;
}

export function mergeSkillSelectionModes(existing, locations, next) {
  const merged = {};
  for (const [location, mode] of Object.entries(existing ?? {})) {
    if (mode === "full" || mode === "subset") merged[location] = mode;
  }
  for (const location of locations) {
    const mode = next?.[location];
    if (mode === "full" || mode === "subset") merged[location] = mode;
  }
  return merged;
}

export function mergeSkillHashes(existing, next) {
  const merged = {};
  for (const [location, hashes] of Object.entries(existing ?? {})) {
    const sanitized = sanitizeHashes(hashes);
    if (Object.keys(sanitized).length > 0) merged[location] = sanitized;
  }
  for (const [location, hashes] of Object.entries(next ?? {})) {
    const sanitized = sanitizeHashes(hashes);
    merged[location] = sanitized;
  }
  return merged;
}

export function sanitizeHashes(hashes) {
  if (!isRecord(hashes)) return {};
  return Object.fromEntries(
    Object.entries(hashes).filter(([, hash]) => typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash)),
  );
}

