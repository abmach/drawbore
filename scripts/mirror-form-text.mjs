// Copy the canonical shared choice-form text into every other skill's
// references/ directory, byte-identical. Repo-only tool: not shipped in the
// npm package (see "files" in package.json). Run after editing
// skills/record/references/questions.md; test/skills.test.js fails on drift.
import { copyFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const skillsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills");
const canonical = path.join(skillsDir, "record", "references", "questions.md");
const targets = ["brainstorm", "discover", "frame", "init-project", "recall", "release", "review"];

for (const skill of targets) {
  const dest = path.join(skillsDir, skill, "references", "questions.md");
  if (!existsSync(path.dirname(dest))) {
    throw new Error(`missing directory for ${skill}; create skills/${skill}/references/ first`);
  }
  copyFileSync(canonical, dest);
  console.log(`mirrored -> skills/${skill}/references/questions.md`);
}
