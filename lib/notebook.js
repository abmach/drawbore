// The .drawbore notebook is curated developer content: created from templates,
// removed only by an explicit purge.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { notebookDirectory, packageRoot } from "./constants.js";
import { assertDirectoryTarget, assertFileTarget, assertPathContained, lineEnding, pathType } from "./fs-utils.js";

export async function preflightNotebook(root) {
  const destination = path.join(root, notebookDirectory);
  await assertDirectoryTarget(destination, notebookDirectory);
  await assertPathContained(root, destination, notebookDirectory);
  for (const subdirectory of ["decisions", "work"]) {
    const sub = path.join(destination, subdirectory);
    await assertDirectoryTarget(sub, `${notebookDirectory}/${subdirectory}`);
    await assertPathContained(root, sub, `${notebookDirectory}/${subdirectory}`);
  }
  const gitignorePath = path.join(root, ".gitignore");
  await assertFileTarget(gitignorePath, ".gitignore");
  await assertPathContained(root, gitignorePath, ".gitignore");
}

export async function createNotebook(root) {
  await preflightNotebook(root);
  const destination = path.join(root, notebookDirectory);
  await mkdir(destination, { recursive: true });
  await cp(path.join(packageRoot, "templates", "record"), destination, {
    recursive: true,
    force: false,
    errorOnExist: false,
  });
  await mkdir(path.join(destination, "decisions"), { recursive: true });
  await mkdir(path.join(destination, "work"), { recursive: true });
  await ensureGitignoreNote(root);
}

// Ensure the notebook's tracked-by-default status is documented in the repo's
// .gitignore. We never add .drawbore/ to the ignore list — the comment exists
// so a future reader (or agent) knows its absence from the ignore list is
// intentional, and knows the sanctioned path if they want it local instead.
export const GITIGNORE_NOTEBOOK_NOTE = [
  "",
  "# `.drawbore/` is tracked on purpose: it is this project's durable context,",
  "# validated by `drawbore check`. To keep it local instead, remove it from the",
  "# repository (git rm -r --cached .drawbore) and add a `.drawbore/` line here —",
  "# that is a deliberate choice, not the default.",
  "",
].join("\n");

function gitignoreNote(nl) {
  return GITIGNORE_NOTEBOOK_NOTE.replace(/\r?\n/g, nl);
}

export async function ensureGitignoreNote(root) {
  const gitignorePath = path.join(root, ".gitignore");
  let existing = "";
  try {
    existing = await readFile(gitignorePath, "utf8");
  } catch {
    existing = "";
  }
  if (existing.includes("# `.drawbore/` is tracked on purpose")) return false;

  const nl = lineEnding(existing);
  const separator = existing.length === 0 || existing.endsWith(nl) ? "" : nl;
  const next = `${existing}${separator}${gitignoreNote(nl)}`;
  await writeFile(gitignorePath, next, "utf8");
  return true;
}

// The notebook is curated developer content, so only an explicit purge removes
// it — together with the .gitignore note the installer added for it.
export async function removeNotebook(root) {
  const directory = path.join(root, notebookDirectory);
  if ((await pathType(directory)) === null) return false;
  await assertPathContained(root, directory, notebookDirectory);
  await rm(directory, { recursive: true, force: true });
  await removeGitignoreNote(root);
  return true;
}

export async function removeGitignoreNote(root) {
  const gitignorePath = path.join(root, ".gitignore");
  let existing;
  try {
    existing = await readFile(gitignorePath, "utf8");
  } catch {
    return false;
  }
  if (!existing.includes("# `.drawbore/` is tracked on purpose")) return false;
  const crlfNote = gitignoreNote("\r\n");
  const next = existing.includes(crlfNote)
    ? existing.replace(crlfNote, "")
    : existing.replace(GITIGNORE_NOTEBOOK_NOTE, "");
  if (next.trim() === "") {
    await rm(gitignorePath, { force: true });
    return true;
  }
  await writeFile(gitignorePath, next, "utf8");
  return true;
}

