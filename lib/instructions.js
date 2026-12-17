// Instruction files (AGENTS.md, CLAUDE.md): splice the Drawbore block in and
// out without disturbing the developer's own content or line endings.
import { readFile, realpath, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { instructionMarkers } from "./constants.js";
import { canonicalizeExistingPath, InstallTargetError, lineEnding, pathType } from "./fs-utils.js";

export async function assertInstructionTarget(root, instructionFile) {
  const destination = path.resolve(root, instructionFile);
  const relative = path.relative(root, destination);
  if (relative !== "" && (relative.startsWith("..") || path.isAbsolute(relative))) {
    throw new InstallTargetError(`Cannot write ${destination}: path is outside the project`);
  }
  const canonicalRoot = await realpath(root);
  const canonical = await canonicalizeExistingPath(destination);
  if (canonical === null) {
    throw new InstallTargetError(`Cannot write ${destination}: path cannot be resolved`);
  }
  const canonicalRelative = path.relative(canonicalRoot, canonical);
  if (canonicalRelative !== "" && (canonicalRelative.startsWith("..") || path.isAbsolute(canonicalRelative))) {
    throw new InstallTargetError(`Cannot write ${destination}: path resolves outside the project`);
  }
  const type = await pathType(destination);
  if (type === "directory") throw new InstallTargetError(`Cannot write ${destination}: path is a directory`);
  return destination;
}

// `instructionExists` reports whether a file is already there, so the caller can
// record it before `addInstruction` splices the block in: a file the developer
// had is kept on uninstall, one created from nothing is removed.
export async function instructionExists(root, instructionFile) {
  return (await pathType(await assertInstructionTarget(root, instructionFile))) === "file";
}

function assertMarkerPair(text, destination) {
  const { start: startMarker, end: endMarker } = instructionMarkers;
  const start = text.indexOf(startMarker);
  const end = text.indexOf(endMarker);
  if ((start === -1) !== (end === -1) || (start !== -1 && end < start)) {
    throw new InstallTargetError(`Cannot write ${destination}: instruction file has malformed Drawbore markers`);
  }
  return { start, end };
}

export async function preflightInstruction(root, instructionFile) {
  const destination = await assertInstructionTarget(root, instructionFile);
  const type = await pathType(destination);
  if (type === "file") assertMarkerPair(await readFile(destination, "utf8"), destination);
  return { destination, exists: type === "file" };
}

export async function addInstruction(root, instructionFile, packageData) {
  const destination = await assertInstructionTarget(root, instructionFile);
  const destinationType = await pathType(destination);
  const existing = destinationType === "file" ? await readFile(destination, "utf8") : "";
  // Splicing the template verbatim lets a CRLF template land in an LF file (or
  // the reverse), leaving mixed endings that `git diff` hides and `npm pack`
  // ships. The block and every newline the splice adds follow the destination.
  const nl = lineEnding(existing);
  const block = matchLineEndings(packageData.instructionTemplate.trim(), existing);
  const { start, end } = assertMarkerPair(existing, destination);

  let updated;
  if (start !== -1) {
    updated = `${existing.slice(0, start)}${block}${existing.slice(end + instructionMarkers.end.length)}`;
  } else {
    const separator = existing.length === 0 || existing.endsWith(nl + nl)
      ? ""
      : existing.endsWith(nl)
        ? nl
        : nl + nl;
    updated = `${existing}${separator}${block}${nl}`;
  }
  await writeFile(destination, updated, "utf8");
}

// Remove the Drawbore block from an instruction file. A file carrying only one
// of the two markers is malformed: report it and leave the file untouched, the
// same rule addInstruction follows when it refuses to guess.
export async function removeInstruction(root, instructionFile, options = {}) {
  const destination = path.resolve(root, instructionFile);
  const type = await pathType(destination);
  if (type === null) return { status: "absent" };
  if (type !== "file") return { status: "skipped", reason: `${instructionFile} is not a file` };

  const text = await readFile(destination, "utf8");
  const start = text.indexOf(instructionMarkers.start);
  const end = text.indexOf(instructionMarkers.end);

  if (start === -1 && end === -1) return { status: "absent" };
  if (start === -1 || end === -1 || end < start) return { status: "malformed" };

  const before = text.slice(0, start);
  const after = text.slice(end + instructionMarkers.end.length);
  const nl = lineEnding(text);
  // The block was appended after a blank line; removing it must not leave two
  // blank lines behind.
  const seam = before.endsWith(nl + nl) && after.startsWith(nl) ? after.slice(nl.length) : after;
  const body = `${before}${seam}`;
  // The block was appended with a trailing newline; drop the blank line it
  // leaves at EOF, but never touch a file that continues after the block.
  const updated = seam.trim() === "" ? body.replace(/(?:\r?\n)+$/, nl) : body;
  // An instruction file that carried only the block is now empty. The caller
  // decides whether it existed before the install: deleting a pre-existing file
  // destroys developer content, so only a file this installer created goes.
  if (updated.trim() === "") {
    if (options.dryRun !== true && options.removeEmpty === true) await rm(destination, { force: true });
    else if (options.dryRun !== true) await writeFile(destination, "", "utf8");
    return { status: "removed", emptied: true };
  }
  if (options.dryRun !== true) await writeFile(destination, updated, "utf8");
  return { status: "removed" };
}

export async function diffInstructions(root, instructionFiles, packageData) {
  const drifts = [];
  for (const instructionFile of instructionFiles) {
    const destination = await assertInstructionTarget(root, instructionFile);
    const type = await pathType(destination);
    if (type === null) {
      drifts.push({ file: instructionFile, reason: "missing" });
      continue;
    }
    if (type !== "file") {
      drifts.push({ file: instructionFile, reason: "malformed" });
      continue;
    }
    const text = await readFile(destination, "utf8");
    const { start: startMarker, end: endMarker } = instructionMarkers;
    const start = text.indexOf(startMarker);
    const end = text.indexOf(endMarker);
    if (start === -1 && end === -1) {
      drifts.push({ file: instructionFile, reason: "missing" });
      continue;
    }
    if (start === -1 || end === -1 || end < start) {
      drifts.push({ file: instructionFile, reason: "malformed" });
      continue;
    }
    const installed = text.slice(start, end + endMarker.length);
    const expected = matchLineEndings(packageData.instructionTemplate.trim(), text);
    if (installed !== expected) drifts.push({ file: instructionFile, reason: "modified" });
  }
  return drifts;
}

function matchLineEndings(text, reference) {
  const crlf = lineEnding(reference) === "\r\n";
  return crlf ? text.replace(/\r?\n/g, "\r\n") : text.replace(/\r\n/g, "\n");
}

