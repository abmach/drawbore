// Project discovery and package data shared by the CLI and the installer.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { notebookDirectory, packageRoot, supportedLocations } from "./constants.js";
import { exists, isDirectory } from "./fs-utils.js";
import { isLocationInstalled } from "./skills.js";

export async function loadPackageData() {
  const [manifestText, versionText, instructionText] = await Promise.all([
    readFile(path.join(packageRoot, "templates", "manifest.json"), "utf8"),
    readFile(path.join(packageRoot, "package.json"), "utf8"),
    readFile(path.join(packageRoot, "templates", "instruction.md"), "utf8"),
  ]);

  return {
    ...JSON.parse(manifestText),
    version: JSON.parse(versionText).version,
    instructionTemplate: instructionText,
    packageRoot,
  };
}

export async function findProjectRoot(cwd = process.cwd()) {
  let current = path.resolve(cwd);
  while (true) {
    if (await exists(path.join(current, ".git"))) return current;
    const parent = path.dirname(current);
    if (parent === current) return path.resolve(cwd);
    current = parent;
  }
}

export async function inspectProject(root, packageData) {
  const locations = [];
  for (const [locationPath, instructionName] of Object.entries(supportedLocations)) {
    locations.push({
      path: locationPath,
      instructionName,
      instructionExists: await exists(path.join(root, instructionName)),
      skillsExist: await exists(path.join(root, locationPath, "skills")),
      installed: await isLocationInstalled(root, locationPath, packageData),
    });
  }
  return { root, notebookExists: await exists(path.join(root, notebookDirectory)), locations };
}

