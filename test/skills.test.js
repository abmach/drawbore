import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

// The notebook gate is stated twice per skill: in the description, which the
// model reads at selection time before it has looked at the filesystem, and in
// the first line of the body, which it reads once the skill is loaded. The
// description names the file so the model can check it; the body carries the
// stop. Skills that write a notebook also say so in the description, because
// that is the case where creating one would be a mistake.

const TRIGGER = "in a project with a Drawbore notebook (`.drawbore/index.md` at the repository root)";

// `recall` only reads: if the notebook is gone there is nothing to consult.
const READ_CLAUSE = "If it is missing, the project is not initialized.";

// `frame` and `record` write into `.drawbore/`; without this they could
// bootstrap a notebook in a project that never ran `drawbore install`.
const WRITE_CLAUSE = "If it is missing, do not create it — run `npx drawbore install`.";

const BODY_CLAUSE =
  "Requires `.drawbore/index.md` at the repository root. If it is absent, stop: this project is not initialized with Drawbore. Do not create the notebook or any record — tell the developer to run `npx drawbore install` and offer to continue afterwards.";

// Skills that read or write the notebook. `discover` bootstraps it, and
// `brainstorm`, `review`, `release`, and `init-project` work without one.
const GATED = ["frame", "recall", "record"];
const WRITERS = ["frame", "record"];
const READERS = ["recall"];
const UNGATED = ["brainstorm", "discover", "init-project", "release", "review"];

const skillsDir = path.resolve("skills");

// Only a directory carrying a SKILL.md is a skill; a stray directory without one
// is not, so the scan filters on the file.
async function skills() {
  const entries = await readdir(skillsDir, { withFileTypes: true });
  const names = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      await readFile(path.join(skillsDir, entry.name, "SKILL.md"));
    } catch {
      continue;
    }
    names.push(entry.name);
  }
  return names.sort();
}

function frontMatter(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  return match ? match[1] : null;
}

async function skillText(skill) {
  return readFile(path.join(skillsDir, skill, "SKILL.md"), "utf8");
}

test("every skill ships front matter with a single-line description", async () => {
  for (const skill of await skills()) {
    const matter = frontMatter(await skillText(skill));
    assert.ok(matter, `${skill}/SKILL.md has no front matter`);

    const description = matter.match(/^description: (.+)$/m);
    assert.ok(description, `${skill}/SKILL.md has no description`);
    assert.ok(description[1].trim().length > 0, `${skill}/SKILL.md has an empty description`);
    // Unquoted YAML scalars end at ": ", so a colon-space would truncate the
    // description for every harness that parses it — silently.
    assert.ok(
      !description[1].includes(": "),
      `${skill}/SKILL.md description contains ": " and would parse as a truncated scalar`,
    );
  }
});

test("skills that read or write the notebook state the gate twice", async () => {
  for (const skill of GATED) {
    const text = await skillText(skill);
    assert.ok(text.includes(TRIGGER), `${skill}/SKILL.md description lost the notebook trigger`);
    assert.ok(text.includes(BODY_CLAUSE), `${skill}/SKILL.md body lost the no-bootstrap clause`);
  }
  for (const skill of WRITERS) {
    assert.ok((await skillText(skill)).includes(WRITE_CLAUSE), `${skill}/SKILL.md must say not to create the notebook`);
  }
  for (const skill of READERS) {
    assert.ok((await skillText(skill)).includes(READ_CLAUSE), `${skill}/SKILL.md lost the not-initialized clause`);
  }
});

// The approval gates name a mechanism and a trigger: a choice turn ends in a
// rendered form when one exists, and never on the model's own restatement.
// The trigger says *when* the form is mandatory, not only *how* to ask. An
// agent reading only "offer apply/edit/skip" could satisfy the old clause with
// prose and still be compliant, which is what happened: a review proposed
// eleven findings in a table and asked its question in a sentence, and the
// developer answered by typing ids. `frame` and `release` gate on scope and on
// release authorization respectively; neither claims an execution-approval gate.
const CHOICE_TURN_CLAUSE =
  "A turn that asks the developer to settle a decision ends in a rendered form, not in prose";


// Every skill asks the developer to decide something — scope, a proposal, a
// release authorization — so the asking mechanism is uniform across the set.
// Iterating the directory rather than a hand-kept list makes a new skill fail
// here until it carries the clause.
test("every skill that asks the developer to decide says how", async () => {
  for (const skill of await skills()) {
    const text = await skillText(skill);
    assert.ok(text.includes(CHOICE_TURN_CLAUSE), `${skill}/SKILL.md lost the choice-turn trigger`);
  }
});

test("brainstorm converges without owning project scope", async () => {
  const text = await skillText("brainstorm");

  assert.match(
    text,
    /objective is understood/i,
    "brainstorm must state the objective as part of convergence",
  );
  assert.match(
    text,
    /direction has been agreed/i,
    "brainstorm must require an agreed direction before convergence",
  );
  assert.match(
    text,
    /no unresolved material decision could change the selected direction/i,
    "brainstorm must make the convergence condition observable",
  );
  assert.match(
    text,
    /remaining uncertainties/i,
    "brainstorm must distinguish non-blocking uncertainties from material decisions",
  );
  assert.match(
    text,
    /does not create or update a Change Brief/i,
    "brainstorm must not compete with frame's Change Brief ownership",
  );
  assert.match(
    text,
    /`frame` owns project-specific scope/i,
    "brainstorm must hand project-specific scope to frame",
  );
  assert.match(
    text,
    /Convergence is a transition, not a stopping question/i,
    "brainstorm must not stop at convergence asking whether to implement",
  );
  assert.match(
    text,
    /continue into `frame` in the same session/i,
    "brainstorm must hand off to frame in the same session",
  );
  assert.match(
    text,
    /no notebook, or the developer asked only to brainstorm, end with the summary and no implement question/i,
    "brainstorm-only sessions must end with the summary, not an implement question",
  );
  assert.match(
    text,
    /\*\*Direction\*\*[\s\S]*\*\*Constraints\*\*[\s\S]*\*\*Alternatives\*\*[\s\S]*\*\*Risks\*\*[\s\S]*\*\*Remaining uncertainties\*\*/i,
    "brainstorm must define the complete handoff summary",
  );
  assert.match(
    text,
    /Do not mutate the repository, notebook, or external systems\./i,
    "brainstorm must not authorize side effects",
  );
  assert.doesNotMatch(
    text,
    /unless the developer's request explicitly requires it/i,
    "brainstorm must not make mutation conditional on an unrelated request",
  );
});

test("brainstorm distinguishes exploratory questions from choice turns", async () => {
  const text = await skillText("brainstorm");

  assert.match(
    text,
    /Exploratory questions may be conversational prose/i,
    "brainstorm must preserve free-form exploratory discussion",
  );
  assert.match(
    text,
    /A turn that presents alternatives for reaction stays prose/i,
    "brainstorm must keep exploratory alternatives in prose",
  );
  assert.match(
    text,
    /a turn that asks the developer to settle a decision is a choice turn/i,
    "brainstorm must distinguish a choice turn from an exploratory question",
  );
  assert.match(
    text,
    /one submission/i,
    "brainstorm must collect pending choice units in one submission",
  );
});

test("a commit or push request triggers brief settlement, not silent completion", async () => {
  const frame = await skillText("frame");
  assert.match(
    frame,
    /request to commit or push .* is the trigger to settle/i,
    "frame must treat a commit/push request as the settlement trigger",
  );
  assert.match(
    frame,
    /does not by itself approve removing the brief/i,
    "frame must not read a commit request as removal approval",
  );
  assert.match(
    frame,
    /Never commit and silently leave the brief active/i,
    "frame must not commit and silently leave the brief active",
  );
  assert.match(
    frame,
    /name that one blocker and what remains instead of committing silently past it/i,
    "frame must name a blocking settlement step rather than committing silently past it",
  );

  const record = await skillText("record");
  assert.match(
    record,
    /commit-or-push request .* triggers this reconciliation/i,
    "record must reconcile a settled brief when commit/push is requested",
  );

  const recall = await skillText("recall");
  assert.match(
    recall,
    /asks to commit or push it after review, treat that as the settlement trigger/i,
    "recall must surface settlement at reconcile-after-work time",
  );
  assert.match(
    recall,
    /do not delete it on the commit request alone/i,
    "recall must not delete the brief on the commit request alone",
  );
});

test("the shared form reference collects every unit in one submission", async () => {
  const reference = await readFile(
    path.join(skillsDir, "record", "references", "questions.md"),
    "utf8",
  );
  assert.match(reference, /one (?:decidable )?unit per page/i);
  assert.match(reference, /one submission/i);
  assert.match(reference, /top-level `<fieldset>`/i);
  assert.doesNotMatch(reference, /every page ends the turn/i);
  assert.match(reference, /at most 7 fields/i, "canonical text must state the field budget");
  assert.match(reference, /multi-valued/i, "canonical text must state when a unit may be multi-valued");
  assert.match(reference, /atomic bundles/i, "canonical text must state how dependent edits map to pages");
  assert.match(reference, /discuss first/i, "canonical text must define the discuss-first option");
  assert.match(reference, /mechanically decidable defects/i, "canonical text must state collateral-defect repair");
  assert.match(reference, /cannot be a value inside a checkbox group/i, "canonical text must define discuss-first on multi-valued units");
  assert.match(reference, /discussion topic/i, "canonical text must let discuss carry its topic in the unit's free-text path");
});

test("the shared form reference gives each unit one control and an explicit recommendation", async () => {
  const reference = await readFile(
    path.join(skillsDir, "record", "references", "questions.md"),
    "utf8",
  );
  assert.match(reference, /one decision control/i, "canonical text must limit a page to one decision control");
  assert.match(reference, /Recommendation: <exact option label>/, "canonical text must require a recommendation line");
  assert.match(reference, /Recommendation: none/, "canonical text must allow an explicit no-recommendation line");
  assert.match(reference, /— recommended/, "canonical text must mark the recommended option in its label");
  assert.match(reference, /pre-select the\s+recommended option/i, "canonical text must pre-select a recommended default");
  assert.match(reference, /recommendation of none sets no default/i, "canonical text must leave options unselected for no recommendation");
  assert.match(reference, /stays \*\*undecided\*\*/i, "canonical text must treat an unanswered unit as undecided");
  assert.match(reference, /not the unit's `Skip` outcome/i, "a card skipped in the deck must not be read as the unit's Skip");
  assert.match(reference, /never add a second free-text field/i, "canonical text must forbid a second free-text path");
  assert.match(reference, /harness's form-tool description/i, "canonical text must point at the harness's control documentation");
  assert.match(reference, /examples, not\s+an allowlist/i, "known renderings must stay examples, not an allowlist");
  assert.match(reference, /no pre-selected state/i, "cards must state that they have no preselected answer");
  assert.match(reference, /cards-only/i, "the card rendering must state its cards-only constraint");
  assert.match(reference, /Every single-valued decision control carries an explicit/i, "single-valued controls must offer Discuss first");
});

test("the canonical radio example uses one control and the built-in Other answer", async () => {
  const reference = await readFile(
    path.join(skillsDir, "record", "references", "questions.md"),
    "utf8",
  );
  const example = reference.match(/```html\r?\n([\s\S]*?)```/)?.[1];
  assert.ok(example, "canonical text must keep a worked HTML example");
  assert.equal((example.match(/<fieldset>/g) || []).length, 1, "the example must carry one unit on one page");
  const radios = [...example.matchAll(/<input type="radio" name="([^"]+)"/g)];
  assert.ok(radios.length >= 2, "the example must show a decision control");
  assert.equal(new Set(radios.map((match) => match[1])).size, 1, "the example must carry one decision group");
  assert.match(example, /<strong>Recommendation\.<\/strong>/, "the example must show the Recommendation line");
  assert.match(example, /value="apply" checked> Apply as proposed — recommended/, "the recommended option must be marked and pre-selected");
  assert.match(example, /pre-selected as the recommendation/i, "the example prompt must say the option is a pre-selected default");
  assert.doesNotMatch(example, /<textarea/, "the built-in Other answer is the free-text path; no second field");
  assert.doesNotMatch(example, /value="edit"/, "edit arrives as free text, not as a separate option");
});

test("the shared form reference separates exploration from choice turns", async () => {
  const reference = await readFile(
    path.join(skillsDir, "record", "references", "questions.md"),
    "utf8",
  );
  assert.match(reference, /exploration turn/i, "canonical text must define an exploration turn");
  assert.match(reference, /stays in\s+conversational prose/i, "exploration must stay in prose");
  assert.match(reference, /not a ballot/i, "exploration alternatives must not be a ballot");
  assert.match(reference, /recorded, acted on, or used to scope work/i, "the choice-turn trigger must be a settlement, not any option list");
});

test("the shared form reference names harness capabilities and fallbacks", async () => {
  const reference = await readFile(
    path.join(skillsDir, "record", "references", "questions.md"),
    "utf8",
  );
  assert.match(reference, /accepts a\s+unit as structured data/i, "canonical text must support structured unit tools");
  assert.match(reference, /note attached to the choice/i, "canonical text must define a note attached to the choice");
  assert.match(reference, /replaces the selection/i, "canonical text must define the scalar free-text fallback");
  assert.match(reference, /answer provenance/i, "canonical text must define answer provenance");
  assert.match(reference, /validation and preview/i, "canonical text must define validation and render feedback");
  assert.match(reference, /which recommendations\s+were applied unmodified/i, "provenance must let the agent report applied defaults");
});

test("the shared form reference pre-selects only local units", async () => {
  const reference = await readFile(
    path.join(skillsDir, "record", "references", "questions.md"),
    "utf8",
  );
  assert.match(reference, /only for a \*\*local\*\*\s+unit/i, "pre-selection must be restricted to local units");
  assert.match(reference, /commit, push, tag, publish, or deletion/i, "consequential units must be named");
  assert.match(reference, /require an explicit answer/i, "consequential units must require an explicit answer");
  assert.match(reference, /leave the\s+recommended option unchecked/i, "the worked HTML example must state the consequential rule");
  assert.match(reference, /submitted unchanged is a default/i, "a pre-selected recommendation must be reported as a default");
});

// A skill that names a decision list but not its rendering invites prose. These
// skills carry batch or per-item choices; a prose question there is the failure
// the trigger exists to prevent. A form now carries one decidable unit per page
// and collects all pending units in one submission, so each must say how they
// split without spending one model turn per page. A skill that says "rendered
// form" and keeps a one-turn-per-page instruction fails here.
const FORM_SKILLS = ["brainstorm", "discover", "frame", "init-project", "recall", "record", "release", "review"];
const UNIT_RULE = "one decidable unit per page";

test("skills with a batch or per-item decision name the form that collects it", async () => {
  for (const skill of FORM_SKILLS) {
    const text = await skillText(skill);
    assert.match(text, /rendered form/, `${skill}/SKILL.md offers a decision list without naming the form that collects it`);
    assert.match(text, /free-text field|free-text path/, `${skill}/SKILL.md must keep a free-text path for answers the options do not cover`);
    assert.match(
      text,
      new RegExp(UNIT_RULE),
      `${skill}/SKILL.md must state that a form carries ${UNIT_RULE}`,
    );
    assert.match(
      text,
      /one submission|submits the form once|collecting all/i,
      `${skill}/SKILL.md must collect pending units in one submission`,
    );
  }
});

// Every form-rendering skill ships its own copy of the canonical form text so
// a `--skills` subset install stays self-contained, and reads its copy before
// asking instead of restating the rules. A drifted copy or a reintroduced
// restatement fails here.
test("every skill carries a byte-identical copy of the shared form text", async () => {
  const canonical = await readFile(path.join(skillsDir, "record", "references", "questions.md"), "utf8");
  for (const skill of FORM_SKILLS) {
    const copy = await readFile(path.join(skillsDir, skill, "references", "questions.md"), "utf8");
    assert.equal(copy, canonical, `${skill}/references/questions.md differs from the canonical shared form text — run node scripts/mirror-form-text.mjs`);
    const text = await skillText(skill);
    assert.match(text, /references\/questions\.md/, `${skill}/SKILL.md must point at its copy of the shared form text`);
    assert.match(text, /read(?: it)? before asking/i, `${skill}/SKILL.md must tell the agent to read its copy before asking`);
    assert.doesNotMatch(text, /blocking prompt/, `${skill}/SKILL.md must not restate the shared form rules`);
  }
});


// The notebook is read by a session that was not in the conversation: that is
// the boundary Drawbore exists to serve. The rule is stated in the three
// skills that write artifacts a later reader meets cold — `record` for the
// notebook, `frame` for the Change Brief, `discover` for the initial record.
// A skill that says "write clearly" without naming the reader and the
// dependency it must not carry is satisfiable by prose that still assumes the
// session, which is the failure the rule exists to prevent.
const READER_CLAUSE =
  "for a reader who is capable and has none of the author's implicit knowledge";
const READER_SKILLS = ["discover", "frame", "record"];

test("skills that write durable context state who the reader is", async () => {
  for (const skill of READER_SKILLS) {
    const text = await skillText(skill);
    assert.ok(
      text.includes(READER_CLAUSE),
      `${skill}/SKILL.md does not state the context-free reader its artifacts are written for`,
    );
    assert.match(
      text,
      /[Aa]s discussed/,
      `${skill}/SKILL.md must name the session-dependent phrasing its rule forbids`,
    );
  }
});

test("skills that write durable context keep the rule non-degrading", async () => {
  for (const skill of READER_SKILLS) {
    const text = await skillText(skill);
    assert.match(
      text,
      /no loss of detail|no loss of precision|rather than simplification|completeness rather than simplification/i,
      `${skill}/SKILL.md invites simplified or imprecise prose; the reader is capable and the rule must not degrade the artifact`,
    );
  }
});

test("release verification does not mutate the repository after publication", async () => {
  const text = await skillText("release");
  assert.match(
    text,
    /Verification is read-only: do not add, edit, or remove tracked files to record publication/i,
    "release must not create a post-release documentation commit",
  );
  assert.match(
    text,
    /CHANGELOG\.md/,
    "release must identify the changelog as affected by post-publication edits",
  );
});

test("skills that work without a notebook do not claim to require one", async () => {
  for (const skill of UNGATED) {
    const text = await skillText(skill);
    assert.ok(
      !text.includes(TRIGGER),
      `${skill}/SKILL.md claims the notebook precondition but does not need a notebook`,
    );
  }
});

// The instruction block lands in AGENTS.md or CLAUDE.md, which every later
// session reads before it loads a skill. A rule stated only in the skills is
// absent from the session that never loads one.
test("the installed instruction block states the same reader bar", async () => {
  const template = await readFile(path.resolve("templates", "instruction.md"), "utf8");
  assert.ok(
    template.includes(READER_CLAUSE),
    "templates/instruction.md lost the context-free reader clause",
  );
  assert.match(
    template,
    /[Aa]s discussed/,
    "templates/instruction.md must name the session-dependent phrasing its rule forbids",
  );
});

// Scaffolding writes the developer's repository, but the skill must not treat
// permission to generate files as permission to publish their history. The
// commit and push actions each need an explicit consent that names them.
const INIT_PROJECT_CONSENT_CLAUSE =
  "Before committing or pushing the scaffold, obtain explicit developer consent naming each exact action.";
const INIT_PROJECT_GENERATION_IS_NOT_CONSENT =
  "Consent to generate the scaffold is not consent to commit or push it.";
const INIT_PROJECT_ACTIONS_ARE_SEPARATE =
  "Consent to commit does not authorize a push, and consent to push does not authorize a commit.";

test("init-project requires explicit consent before committing or pushing the scaffold", async () => {
  const text = await skillText("init-project");
  assert.ok(
    text.includes(INIT_PROJECT_CONSENT_CLAUSE),
    "skills/init-project/SKILL.md must require explicit consent before a scaffold commit or push",
  );
  assert.ok(
    text.includes(INIT_PROJECT_GENERATION_IS_NOT_CONSENT),
    "skills/init-project/SKILL.md must not treat scaffold-generation consent as commit or push consent",
  );
  assert.ok(
    text.includes(INIT_PROJECT_ACTIONS_ARE_SEPARATE),
    "skills/init-project/SKILL.md must require separate consent for a scaffold commit and push",
  );
});

// `frame`'s brief is the other artifact a later session meets cold; the rule
// has to reach the section list, not only the skill's prose.
test("the Change Brief format states the reader bar", async () => {
  const format = await readFile(
    path.resolve("skills", "frame", "references", "change-brief.md"),
    "utf8",
  );
  assert.match(
    format,
    /none of the session's implicit knowledge/,
    "skills/frame/references/change-brief.md lost the reader bar",
  );
  assert.match(
    format,
    /as discussed/,
    "skills/frame/references/change-brief.md must name the session-dependent phrasing its rule forbids",
  );
});