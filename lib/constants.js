// Shared constants: harness locations, instruction files, marker filenames.
// Import from here rather than re-declaring; marker validation, install paths,
// and the prompts all key off these tables.
import path from "node:path";
import { fileURLToPath } from "node:url";

export const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const supportedLocations = Object.freeze({
  ".agents": "AGENTS.md",
  ".claude": "CLAUDE.md",
  ".codex": "AGENTS.md",
  ".cursor": "AGENTS.md",
  ".omp": "AGENTS.md",
  ".opencode": "AGENTS.md",
});

export const supportedInstructionFiles = Object.freeze(["AGENTS.md", "CLAUDE.md"]);
export const supportedInstructionSet = new Set(supportedInstructionFiles);

// A marker is repository-tracked and hand-editable, so only the documented
// harness locations may name a destination; an entry such as "../escape" or an
// absolute path would otherwise become a write target outside the project.
// `in` would also accept inherited keys like "toString", hence Object.hasOwn.
export function isSupportedLocation(value) {
  return typeof value === "string" && Object.hasOwn(supportedLocations, value);
}

export const notebookDirectory = ".drawbore";
export const installMarkerFile = ".drawbore-install.json";
export const skillMarkerFile = ".drawbore-skill.json";
export const updateCheckCacheFile = ".drawbore-update-check.json";

export const instructionMarkers = Object.freeze({
  start: "<!-- drawbore:start -->",
  end: "<!-- drawbore:end -->",
});

