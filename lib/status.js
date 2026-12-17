// Read-only install status for `drawbore status`: installed version, latest
// engine-compatible package version, skill drift, and instruction-block drift.
import {
  assertMarkerInstructions,
  assertMarkerSkillSelection,
  assertMarkerSkills,
  MarkerError,
  readInstallMarker,
  readMarkerLocations,
  resolveUpdateSelection,
} from "./marker.js";
import { diffInstructions } from "./instructions.js";
import { isUpdateCacheIgnored } from "./notebook.js";
import { diffSkills } from "./skills.js";
import { compareVersions, resolveLatestVersion } from "./update-check.js";

export async function collectStatus(root, packageData, options = {}) {
  const marker = await readInstallMarker(root);
  const locations = readMarkerLocations(marker);
  assertMarkerSkills(marker, packageData.skills);
  assertMarkerSkillSelection(marker);
  if (locations.length === 0) {
    throw new MarkerError("No existing Drawbore install found. Run `drawbore install` first.");
  }

  const instructionFiles = await assertMarkerInstructions(root, marker);
  const selection = resolveUpdateSelection(marker, packageData);
  const skillDrift = await diffSkills(root, locations, selection);
  const instructionDrift = await diffInstructions(root, instructionFiles, packageData);
  const installedVersion = typeof marker.version === "string" ? marker.version : null;

  const remote = await resolveLatestVersion(root, {
    offline: options.offline === true,
    fetchImpl: options.fetchImpl,
    nodeVersion: options.nodeVersion,
    registryUrl: options.registryUrl,
    timeoutMs: options.timeoutMs,
    now: options.now,
    writeCache: await isUpdateCacheIgnored(root),
  });

  let updateAvailable = null;
  if (installedVersion !== null && remote.latestVersion !== null) {
    const comparison = compareVersions(remote.latestVersion, installedVersion);
    if (comparison !== null) updateAvailable = comparison > 0;
  }

  const outdated = updateAvailable === true;
  const drifted = skillDrift.length > 0 || instructionDrift.length > 0;
  return {
    installedVersion,
    latestVersion: remote.latestVersion,
    updateAvailable,
    outdated,
    drifted,
    skillDrift,
    instructionDrift,
    registry: remote.source,
    cache: remote.cache,
  };
}
