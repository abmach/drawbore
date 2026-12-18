# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.19.0] - 2026-12-18

### Changed

- Choice turns now end in a rendered form only when the developer's answer settles a decision; open exploration, comparisons, and alternatives presented for reaction stay conversational prose. All eight skills use the settlement trigger.
- The shared choice-form reference is harness-agnostic: one decision control and one free-text path per unit, one unit per page, explicit `Recommendation:` lines with the recommended option marked, local-only pre-selection, consequential actions unselected with an explicit answer required, `Discuss first` on every single-valued control, multi-valued and atomic-bundle granularity, and omitted units left undecided.
- Form controls are selected from the harness's documented capabilities with explicit fallbacks for structured units, choice-plus-note answers, scalar `Other`, answer provenance, and validation/preview; HTML and card renderings are examples, not an allowlist.
- The shared reference is more compact, decisions 0004 and 0014 are superseded by 0015, and `system.md`, `principles.md`, and the decision index reflect the current contract.

## [0.18.0] - 2026-12-17

### Added

- `drawbore status [--json] [--offline]` reports the installed version, latest engine-compatible `drawbore` version, skill drift, instruction-block drift against the running package's template, cache age, and registry source; it exits 1 when outdated or drifted and 0 when current or unknown.
- The latest-version check is cached for 24 hours in `.drawbore-update-check.json`; `install` and `update` add it to `.gitignore` (including `--no-notebook`), and `uninstall` removes it.
- `drawbore update` refuses to downgrade when the marker's `version` is newer than the running package unless `--allow-downgrade` is passed.
- The installed Drawbore instruction block tells agents to run `drawbore status --json` at session start and, when outdated, present a form before running `npx`/`bunx drawbore@latest update`; the form offers an optional dependency bump when `drawbore` is declared in `package.json`.

### Fixed

- `drawbore install` and `drawbore update` validate instruction, notebook, and marker destinations before copying skills, so a malformed instruction file or a file where a directory belongs no longer leaves an unrecorded partial install.
- `drawbore update` preserves a legacy marker's missing `existedBefore` field, so a later `uninstall` keeps a pre-existing block-only instruction file.
- `drawbore check` accepts URI-escaped, balanced-parenthesis, and angle-bracket link destinations (including spaces) in `index.md` and records, ignores links inside inline code spans, and resolves reference-style links in `index.md`.
- `drawbore check --fix`, instruction-block removal, and the `.gitignore` note preserve CRLF line endings.
- `drawbore install --dry-run` reports ownership conflicts; `drawbore uninstall --dry-run` reports directories a real uninstall would prune.

### Changed

- `README.md` documents `S001` stale-candidate notes as advisory; `W` warnings fail `--strict`.
- The `record` skill no longer repeats “record record”.

## [0.17.0] - 2026-12-11

### Changed

- BREAKING: the install command is now `drawbore install`, not `drawbore init`. `drawbore init` is rejected as an unknown command (exit 2, usage printed); there is no alias. Scripts and docs that called `drawbore init` must switch to `drawbore install` — flags are unchanged.

## [0.16.2] - 2026-12-11

### Fixed

- A converged `brainstorm` session no longer ends by asking in prose whether to implement the direction: convergence continues into `frame` in the same session for Drawbore changes (whose scope questions are a form choice turn), and a brainstorm-only session ends with the handoff summary.
- A request to commit or push reviewed, verified work is now the trigger to settle its Change Brief — `frame`, `record`, and `recall` propose durable consequences and brief removal together in a form before committing, so an approved removal rides in that commit instead of the brief being silently left active; a blocking settlement step is named rather than committed past silently.

## [0.16.1] - 2026-12-09

### Changed

- The shared choice-form free-text field now explicitly serves both edit (replacement wording) and discuss first (the discussion topic): when discuss is selected, the agent reads the field — or the harness's Other text — as the topic, and asks what to discuss when it is empty.

## [0.16.0] - 2026-12-09

### Added

- `drawbore check` now resolves reference-style links (full, collapsed, and shortcut when defined) and destinations containing balanced parentheses, including angle-bracket form; link-like text inside inline code spans is ignored, and URI-escaped targets (`%20`) resolve to the spaced filename.

### Changed

- `S001` stale candidates no longer fire on terms the superseding decision itself carries, and a record reports at most one `E020`.
- The shared choice-form rules define discuss-first on multi-valued units (select nothing and say so in free text, or a preceding discuss unit; never a checkbox value), require exactly one decision group per page, and the `release` skill settles completed Change Briefs before tagging. Decision 0012 requires a cold through-skill re-probe, graded per dimension, after every canonical form-text change.

## [0.15.0] - 2026-12-09

### Added

- `drawbore check` reports broken relative links in any record except `index.md` as the warning `W005`, resolved relative to the containing file (anchors stripped, fenced code and external URLs ignored; anchor existence inside an existing file is not checked). `E019` reports a `superseded_by` target dated strictly before the record it replaces, and `E020` reports a `superseded_by` chain terminating at a decision that is not `accepted`, or declared by a `proposed` or `deprecated` record. `--fix` does not repair W005, E019, or E020.
- Every skill now ships a byte-identical copy of the shared choice-form rules under its own `references/questions.md`, canonical in the `record` skill and asserted identical by the test suite, so `--skills` subset installs stay self-contained. The shared rules gain multi-valued units, atomic bundles as one page, a discuss-first option distinct from apply/edit/skip, and repair of mechanically decidable defects in records being amended.

### Changed

- Skills state only the choice-turn trigger and read their own copy of the shared form rules before asking, instead of restating them; test coverage extends to all eight form-rendering skills.

- Decision 0011 gates new capabilities on measured agent-behavior failures: checker codes and scoped skills work proceed, structured retrieval does not until retrieval failures are observed in real use.

## [0.14.0] - 2026-12-09

### Security

- Canonical containment now also covers the skills destination, each installed skill path (including nested paths within a skill) and the `.drawbore` notebook destination: `init`, `update` and `uninstall` refuse a symlinked skill or notebook path that resolves outside the project, instead of copying or removing content through it. Harness-location and instruction-file containment are unchanged.

### Added

- `drawbore check` reports `E018` when a notebook file or directory exists but cannot be read (any error other than missing), with the underlying error in the message. A missing required file still reports `E009`.
- The library exports `PromptCancelledError`: cancelling an installer prompt now throws it for the CLI to report, instead of the prompt layer ending the process. CLI behaviour on cancel is unchanged (message printed, exit 0, nothing installed).

### Changed

- `drawbore check --fix` reports an unreadable decisions directory or record by message and exits 1, instead of silently doing nothing.
- Runtime dependency `@inquirer/prompts` is now `^9.0.0` (was `^8.7.5`, locked 8.8.0). Its Node engine range is unchanged, so Drawbore's `engines` floor does not move.

## [0.13.0] - 2026-12-04

### Added

- The `release` and `init-project` skills now cover Azure Pipelines: tag-trigger semantics, and the fact that Azure is not an npm trusted publisher (no OIDC stage publishing, no provenance). Options documented: run build/tests in Azure and stage the publish manually, publish to Azure Artifacts instead of npmjs, or use a scoped npm granular token without provenance. The `release` skill also states the current trusted-publishing providers (GitHub Actions, GitLab CI/CD, CircleCI cloud).

## [0.12.0] - 2026-12-03

### Added

- `drawbore check` reports `E017` when the `superseded_by` relation forms a cycle (including a self-loop). Each distinct cycle is reported once, attributed to its lowest-numbered member; chains that terminate at an unsuperseded decision are unaffected.

## [0.11.1] - 2026-12-03

### Fixed

- Skill routing: `brainstorm` now claims ideation and proposal requests (suggest ideas or enhancements, propose new features or directions, what to build or do next) and `review` no longer claims them — it reports defects and risks in what already exists and defers ideation to `brainstorm`. Previously `review` advertised itself as covering enhancement proposals and absorbed those requests.

## [0.11.0] - 2026-12-03

### Fixed

- `drawbore check` now reports a missing notebook artifact for every required file, not only `index.md`. A notebook missing `context.md`, `glossary.md`, `principles.md`, `system.md`, or `stack.md` fails under `--strict` with E009 (`missing required notebook file: <name>`) instead of passing silently; the message for a missing `index.md` is unchanged.
- `drawbore check` no longer reports a false S001 when a superseded decision's title term appears only inside a larger word (for example "form" inside "Malformed"). `staleCandidates` now matches whole words; a real whole-word occurrence still reports S001.

### Added

- A dogfooded-install guard in the test suite compares the shipped `skills/` tree against `.omp/skills/` (ignoring install markers) and fails on drift, so editing a skill without re-running `node bin/drawbore.js update` no longer passes silently.

### Changed

- The `engines` range is now `^22.22.2 || ^24.15.0 || >=26.0.0`, matching the locked `@inquirer/prompts` requirement. Node 23.x and Node 24.0–24.14 are no longer admitted by the manifest.
- The installer (`lib/installer.js`) is split into focused modules (`constants`, `fs-utils`, `marker`, `skills`, `instructions`, `notebook`, `project`); the public API re-exported by `lib/index.js` is unchanged.
- CI declares explicit `stages: [test, deploy]` instead of relying on GitLab's defaults.

## [0.10.0] - 2026-11-25

### Added

- The portable `brainstorm` skill explores an idea through discussion, materially different alternatives, constructive challenge, and convergence on an agreed direction. It works with or without a Drawbore notebook, keeps free-form exploratory questions distinct from rendered choice forms, and hands project-specific scope to `frame` without maintaining a competing Change Brief.

### Fixed

- `drawbore update` now distinguishes full skill installs from explicit `--skills` subsets in the install marker. A full install receives skills added by newer package versions, while an explicit subset remains unchanged. Markers created before the new metadata existed keep their recorded set and are not widened automatically. The new `skillSelectionByLocation` field is validated as a trust boundary: unsupported locations and invalid modes are rejected before `init`, `update`, or `uninstall` changes anything.
- Rerunning `drawbore init` now preserves the install marker's original instruction-file ownership. A file Drawbore created from nothing is no longer misclassified as developer-owned after a second install.

## [0.9.0] - 2026-11-24

### Changed

- Choice forms now collect every pending decision in one submission while preserving one detailed decidable unit per page. Each unit is a top-level fieldset with its full proposal, evidence, options, and free-text path; the developer reviews the pages and submits once instead of consuming a model turn per question. A second form is requested only when the developer asks to edit wording.

## [0.8.3] - 2026-11-24

### Security

- Harness locations now use canonical containment before installation, refresh, or removal. A supported location symlinked or junctioned outside the repository is refused before Drawbore writes or deletes content through it.
- Marker-controlled skill names and instruction files are validated before mutation. Unknown skill names cannot become traversal paths, and instruction files outside the supported `AGENTS.md`/`CLAUDE.md` set are refused even when they are inside the project.

### Fixed

- Instruction-file ownership is now deterministic. A marker without `existedBefore` keeps the file, a pre-existing file containing only the Drawbore block is left empty after removal, and `init` refuses a file with only one Drawbore marker instead of creating an unreversible second pair.
- `--force` now replaces a foreign skill directory or a file occupying a skill directory while preserving local edits inside an owned skill.
- `drawbore check --fix` allocates repaired decision IDs above the highest existing ID, so retired decision identities are never reused.

### Changed

- The GitLab CI release pipeline now exits nonzero when the manifest version is already published to npm instead of completing as a no-op. The staged-publish job installs the reviewed exact npm CLI version `11.21.3` rather than floating within npm 11.

## [0.8.2] - 2026-11-23

### Changed

- The `release` skill now treats publication verification as read-only. After the release commit and tag, it reports registry approval, version availability, and provenance without editing tracked files, including `CHANGELOG.md`. This prevents an immediate post-release documentation commit and keeps the tagged release identical to the repository's release state.
- The changelog no longer records npm publication as a version change. The `0.8.1` and `0.8.0` entries now contain only the changes made by those versions.

## [0.8.1] - 2026-11-21

### Fixed

- `release` no longer tells a maintainer to expect `attestations: null` for a staged publish. `--provenance` on `stage publish` mints the attestation in CI at stage time, so approval publishes a staged artifact whose provenance badge is already present; drawbore@0.8.0's registry bundle carries an npm publish attestation plus an SLSA v0.2 predicate built by GitLab CI pipeline 3097342347 (runner 54907241, entry point `stage-npm`, commit `f5aedd3ea40e67d83b28fd03337c8a5d05a000dc`). The skill now says to read both predicate types from the attestation bundle with `npm view <pkg>@<version> dist.attestations` and the registry attestation endpoint, never assuming either presence or absence.

## [0.8.0] - 2026-11-21

### Changed

- A choice turn now asks about **one decidable unit per form** instead of collecting every candidate into a single form. Decision 0004 made the rendered form mandatory but said nothing about how much one form could hold, so `discover` collected six artifact candidates at once, `frame` put the whole scope interview in one form, `init-project` settled four questions in one, and `review` rendered a checkbox per finding. Each of those asked ten to forty decisions on one screen, and the model compressed the options to fit — the developer saw labels instead of proposals and could not discuss any single item. Every skill now states the unit rule, orders units by the cost of a wrong answer, opens each page with a map line naming its position and how many remain, keeps the proposal and evidence above the fields, and ends the turn at each page. `skills/record/references/questions.md` carries the full form shape and field budget.

## [0.7.0] - 2026-11-20

### Security

- The install marker's instruction destinations are now checked with canonical containment, not lexical path containment alone. A marker entry whose existing target or any existing ancestor resolves outside the project is refused by `update` and `uninstall` before anything is written, so a symlink inside the repository can no longer redirect a write or a deletion to a file outside it. Broken symlinks and symlink loops have no canonical target and are refused as well.

### Fixed

- Running `drawbore init` again no longer orphans the previous install. The marker accumulates locations, instruction files, and per-location skill sets instead of replacing them, so one later `drawbore uninstall` reverses every accumulated location. Each location keeps its own skill subset through `update` and `uninstall`; a refresh no longer widens a restricted location to the global skill list.
- A malformed or unreadable `.drawbore-install.json` is reported as a corrupt marker with exit 1 instead of being silently treated as "no install". `init` reads and validates the existing marker before its first write, so a corrupt marker cannot leave a partially installed tree behind.
- `drawbore check` now requires the notebook index and enforces the decision-record format the `record` skill documents: a numeric filename prefix with a kebab-case slug, `id`, `status`, `significance`, and `date` front matter, a valid significance value, a real calendar date, and the Context, Decision, Rationale, Alternatives considered, and Consequences sections. New codes E009–E016 report each violation.
- `drawbore check --fix` updates `index.md` links when it renumbers a duplicate decision, so the repair no longer leaves the stale-link warnings it caused.
- The `init-project` skill no longer tells an agent to commit and push the scaffold unconditionally. Commit and push each require their own explicit developer consent, and consent to generate the scaffold is not consent to publish it.

### Added

- `drawbore init --no-notebook` and `drawbore init --no-instruction` let a non-interactive caller install skills only, without creating a notebook or editing an instruction file. Contradictory flag pairs are rejected with exit 2 instead of being resolved by option order.

### Changed

- The repository runtime floor is now Node >= 22.22.2, matching the locked `@inquirer/prompts` 8.8.0 engine range. The floor CI job is pinned to `node:22.22.2` instead of floating on the latest Node 22 release, and the staged publish job waits for that job as well as the modern-runtime job.
- CI runs `npm run check`, a new script that applies the strict structural check to this repository's own Drawbore notebook, on every branch, merge request, and tag.
- The README documents every `.drawbore-install.json` field and the complete explicit-init option matrix.

## [0.6.0] - 2026-11-19

### Added

- Durable records and Change Briefs are now written for **a reader who is capable and has none of the author's implicit knowledge** — the next session, which reads `.drawbore/` and nothing else. The Smart Kid Principle from Chapter 4 of *Spec-Driven Development* (Felipe Fontoura), applied at record level rather than spec level, with the "kid" framing dropped: the rule is completeness, not simplification. `record` gains a section naming the checks (every claim grounded in the entry, no "as discussed" / "same as before" / unresolvable pronoun, glossary terms resolved, conditions stated with trigger and failure path) and a boundary against degrading a record to make it readable. `frame` applies the same bar to `Purpose`, `Scope`, `Non-goals`, and `Acceptance`, and its Change Brief format states it and requires acceptance as input, environment, and observable result. `discover` checks initial entries against the same bar before writing. The installed instruction block carries it too, so a session that never loads a skill still reads it in `AGENTS.md` or `CLAUDE.md`. `review` and `init-project` are unchanged: their artifacts address the developer in the current session.
- Principle 7, *Context is written for a reader with no session*, and decision `0005`, which records the choice, its alternatives, and the reason `review` and `init-project` are excluded.
- `test/skills.test.js` pins the reader sentence in `record`, `frame`, and `discover`, the non-degradation clause that keeps the rule from decaying into "explain it like I'm five", the instruction block, and the Change Brief format.

### Fixed

- `package-lock.json`'s root `engines.node` was `>=20` while `package.json` has required `>=22.13.0` since 0.5.2: the previous version bumps edited the lockfile's two `version` fields by hand and left the stale `engines` behind. Regenerating it with `npm install --package-lock-only` brings the two manifests back into agreement. No dependency versions changed.

## [0.5.3] - 2026-11-19

### Changed

- All seven skills now say *when* the rendered form is mandatory, not only *how* to ask. The shared clause already required the harness's question tool, but "offer apply/edit/skip" read as satisfiable in prose — a review proposed eleven findings in a table and asked its question in a sentence, and the developer answered by typing ids. The trigger is verbatim across the set: a turn that ends by asking the developer to choose ends in a rendered form.
- `discover`, `record`, `recall`, and `review` name the form that collects their decision instead of only listing the options: `discover` gets one checkbox group per artifact with the candidate and evidence inline; `record` and `recall` get apply/edit/skip with a free-text field for the wording `edit` asks for; `review` phase 1 selects ids by checkbox grouped by severity, and phase 2.1 restates scope with one checkbox per id so a single item can be vetoed. `frame` and `init-project` say "rendered form" rather than "one form".
- `test/skills.test.js` pins the trigger in every skill and asserts the four decision-carrying skills name the form and keep a free-text path, so a new skill fails the suite until it does.

## [0.5.2] - 2026-11-19

### Security

- `update` and `uninstall` validate the marker's `instructions` entries against containment inside the project before writing anything. The marker is repository-tracked and hand-editable, and the entry was previously passed straight to the filesystem: `instructions: ["../outside/AGENTS.md"]` made `update` write a block into a file outside the working tree and `uninstall` delete that file outright when the block was its whole content. `locations` were already validated; `instructions` now are too, and a violation is reported with exit 1 before the first write.

### Fixed

- `drawbore init` no longer crashes with an `EEXIST` stack trace when a file sits where a skill directory belongs. The per-skill target type is checked in preflight, so the case is reported as a conflict — and no earlier skill has landed — instead of aborting after a partial install.
- `drawbore init` with no flags on a non-TTY stream (a pipe, a CI job) now exits 2 and writes nothing, instead of silently installing seven skills, a notebook, and an instruction file that nobody asked for. The interactive confirm is the gate, and a stream nobody reads cannot answer it.
- `drawbore uninstall` no longer deletes an instruction file the developer already had. The marker now records which instruction files existed before the install (`existedBefore`), and only a file the installer created from nothing is removed with its block; a marker written before that field keeps the file rather than guessing.
- `drawbore uninstall` removes the `.gitignore` note the installer added, even when the notebook itself survives. The note described an install that no longer exists.
- `drawbore check` now checks the index map one level deeper: once `decisions/` or `work/` is linked, every record inside it must be linked too. A decision the index never named was invisible to any agent following the index.

### Changed

- `engines` is now `>=22.13.0`. The lockfile pins `@inquirer/prompts` 8.8.0, whose own floor is `^22.22.2 || ^24.15.0 || >=26.0.0`; declaring `>=20` promised a runtime the dependency does not support. CI's `test-node20` job becomes `test-node22` to test the declared floor instead of a line the manifest excludes.
- `isForeignSkill` and the drift report share one byte comparison (`divergentFiles`). They had drifted apart on the type-mismatch rule: a directory where the package has a file was "preserved" in one and "divergent" in the other. The distinction is now an explicit option rather than two copies of the loop.
- Expected failures — an unwritable destination, an unsupported marker entry, a skill this install does not own — are one-line messages with exit 1, selected by error type instead of by matching message prefixes.
- README and `.drawbore/stack.md` state the dependency-resolution split: the lockfile pins 8.8.0 for the repository, while a consumer without one resolves an engine-matched 8.7.5 on Node 20 and 8.8.0 on Node 22+. `.drawbore/context.md` no longer claims a spinner that was removed in 0.2.0.

## [0.5.1] - 2026-11-19

### Changed

- All seven skills now gate on the developer's answer with the same structured-question clause, verbatim. `init-project`, `frame`, and `release` previously asked in prose while the other four mandated the harness's question tool, so the same conversation produced a rendered form in one skill and a wall of text in the next.
- `init-project` settles its four scaffold questions in one form instead of a run of single questions. `frame` gates scope the same way, and its boundary line now reads execution-approval gates — a scope question was previously forbidden by a clause that also forbade approval gates.
- `release` states its authorization step separately: restate the exact actions, mark which are local or public, and treat a release as authorizing only the actions named at that moment. Staged approval stays outside the gate as the maintainer's interactive 2FA step.

### Internal

- `skills.test.js` replaces two hand-kept gate lists with a directory walk, so a new skill fails the suite until it carries the clause. Two assertions become one; the suite reports 79.

## [0.5.0] - 2026-11-18

### Changed

- Every tracked text file is stored as LF, matching what `.gitattributes` has declared since the initial release. 28 files had been committed with CRLF from `ab99f03` onward — the commit path wrote worktree bytes without running git's clean filter, so CR bytes reached the objects while `git diff` still reported no change. The repository, and every published tarball, is now LF end to end.
- `init-project` states what `.gitattributes` does not cover: it governs what git stores and checks out, not what a tool writes to disk, so `eol=lf` is not a guarantee on its own.
- `review` audits line endings against the blobs (`git ls-files --eol`) instead of the worktree. A CRLF rewrite of unchanged text is invisible to `git status` and `git diff`, so the previous worktree-level check passed on exactly the repositories it was meant to catch.

## [0.4.0] - 2026-11-17

### Removed

- `--global` is gone, along with user-level installs. `drawbore init`, `update`, and `uninstall` operate on the project only, and `--global` is rejected as an unknown option. The feature shipped in 0.3.0 and is removed here: one install path, maintained properly, beat two half-maintained ones.

### Fixed

- The `frame`, `recall`, and `record` skills now trigger on the notebook's presence instead of on an instruction file. `recall`'s trigger was "when a project's Drawbore instruction directs you", so in a project with a `.drawbore/` notebook that the running harness could not see — a `CLAUDE.md`-only project under OMP, or an `init --notebook` without `--instruction` — the post-work reconcile silently never ran.
- `init` and `update` no longer splice a CRLF instruction block into an LF instruction file (or the reverse). Mixed endings are invisible to `git diff` and ship in the tarball; the block and every newline the splice adds now follow the destination file.

### Changed

- The notebook gate on `frame`, `recall`, and `record` is stated once instead of twice. The description names `.drawbore/index.md` at the repository root as the trigger and adds only the clause that applies: `recall` notes the project is not initialized, while `frame` and `record` say not to create the notebook. The body keeps the full stop. With user-level installs gone, the only remaining case is a nested repository or a deleted notebook, and the old wording paid for it twice.

## [0.3.1] - 2026-11-17

### Fixed

- `drawbore init` no longer reports a harness location as "already installed" because a skills directory exists there. `.claude/skills` and its siblings often hold other tools' skills, and a stale install marker can outlive the directory it described; a location now counts as installed only when this package's own skills are on disk. Affected locations read "skills directory present, Drawbore not installed" instead.

### Changed

- The four skills that gate on a developer decision (`discover`, `recall`, `record`, `review`) now say how to ask: use the harness's structured question tool when one exists — a blocking prompt that cannot be skipped — otherwise plain text, and never treat the model's own restatement of the options as the answer. `frame`, `init-project`, and `release` keep prose, because they have no approval gate. `test/skills.test.js` pins the shared sentence.

## [0.3.0] - 2026-11-16

### Changed

- The `frame`, `recall`, and `record` skills state their notebook precondition twice: in the description, which an agent reads while choosing a skill, and in the first line of the body, which it reads once the skill is loaded. All three require `.drawbore/index.md` at the repository root and must not create it, so a skill installed globally stops in a project that never ran `drawbore init` instead of bootstrapping a notebook there.
- `test/skills.test.js` pins that contract: every skill must ship a single-line description free of `": "` (which would truncate the YAML scalar), the gated three must carry both clauses, and the ungated four must not claim the precondition.

### Added

- `drawbore uninstall` reverses an install in either scope: it removes the skills the install owns, the Drawbore block from each recorded instruction file, and the install marker. `--dry-run` previews, `--purge` also removes the `.drawbore/` notebook and the `.gitignore` note the installer added.
- `drawbore init --global` and `drawbore update --global` manage a user-level install. Every location has a user-level destination (`~/.agents/skills`, `~/.claude/skills`, `~/.codex/skills`, `~/.cursor/skills`, `~/.omp/agent/skills`, `~/.config/opencode/skills`); the record goes to `~/.config/drawbore/install.json` (XDG-aware), and no notebook or instruction file is written.
- Uninstall never widens ownership: a skill with no Drawbore marker and no matching recorded hashes is reported and left alone, and a skill with local modifications is kept whole with a removal hint instead of being partially deleted.

## [0.2.1] - 2026-11-16

### Fixed

- `init` no longer deletes the content after an unclosed `<!-- drawbore:start -->` marker in an instruction file; the trailing lines are preserved and the block is inserted before them.
- `update` no longer writes outside the project root when the install marker names an unsupported location; it fails with a message instead of creating sibling directories.
- `update` respects the skill subset recorded by `init --skills` instead of silently installing the full set.
- `update` keeps the recorded `notebook` field in the install marker instead of nulling it.
- `update` prints the ownership-conflict message (with the `--force` hint) instead of a stack trace.
- `init --dry-run` prints a single `Would install:` header without the first-install hint; the `Installed:` header no longer leaks into dry-run output.
- `check --json --fix` emits one parseable JSON document with `fixed` and `changed` fields instead of two concatenated objects.
- `update --check` reports the full drift — missing, foreign, path-conflict, and modified skills — instead of only unowned `SKILL.md` divergence.
- `init` and `update` validate every destination before the first write, so a conflict in a later location no longer leaves an unrecorded partial install.

### Changed

- `formatInstallResult` lives only in `lib/prompts.js`, parameterized by `noun`/`firstInstall`; the CLI's private, drifted copy is gone.
- Unused APIs removed: the never-wired spinner (`createSpinner`, `startSpinner`), the `replaceExisting` install option, and the internal `hasSkillMarker` helper.
- CI: the suite runs on branches, merge requests, and tags on Node 24 and Node 20; the publish job `needs: [test]` and pins `npm@^11.15`.
- Bare `drawbore` prints the full help; unknown commands print `Unknown command: <cmd>`.

## [0.2.0] - 2026-11-16

Published to npm as `drawbore@0.2.0` — staged via GitLab CI, maintainer approved with 2FA.

### Changed

- **Breaking:** `drawbore init --replace-skills` is removed. Use the new `drawbore update` command to refresh an existing install; it re-copies the package's skills while preserving locally-modified ones. Scripts calling `init --replace-skills` must switch to `update`.

### Added

- `drawbore update` — refreshes an existing install: re-copies skills (preserving local edits), re-applies the instruction block, and refreshes the install marker. Supports `--dry-run`, `--check` (drift report, exit 1 on divergence), and `--force` (ownership conflicts). Requires an existing install; run `drawbore init` first.

## [0.1.2] - 2026-11-16

### Fixed

- `check --fix` renumbers a duplicate decision id to the widest existing filename prefix, so `1-dup.md` next to `0007-other.md` becomes `0002-dup.md`, not `2-dup.md`.
- `isForeignSkill` reads a skill's marker once instead of twice per skill.
- A principle whose `Source:` note wraps onto a continuation line is recognized instead of reported as missing one.
- `--version` and `--help` respect the invoked command: `check --help` prints check usage.

### Added

- `init --dry-run` prints the install plan without writing anything.
- `init` documents `.drawbore/`'s tracked-by-default status in `.gitignore`, with the sanctioned path for keeping it local instead.
- The TTY location prompt says to select none to skip, matching the non-TTY fallback.

## [0.1.1] - 2026-11-16

Published to npm as `drawbore@0.1.1` — the first release through the staged-publish pipeline (GitLab CI staged, maintainer approved with 2FA).

### Fixed

- `drawbore init` with no flags now runs the interactive installer: checkbox prompts for harness locations, notebook creation, instruction files, and a final confirmation. The prompt layer existed in `lib/prompts.js` but was never wired into the CLI, so a bare `init` silently installed hardcoded defaults. Non-TTY streams (CI, pipes) still use the defaults without prompting.

## [0.1.0] - 2026-11-16

Published to npm as `drawbore@0.1.0` (bootstrap publish; the first staged release is next).

### Added

- Consent-aware installer for `.agents`, `.claude`, `.codex`, `.cursor`, `.omp`, and `.opencode`.
- `.drawbore/` notebook templates and a structural checker.
- `drawbore init` and `drawbore check` CLI commands.
- Seven portable skills: `discover`, `recall`, `frame`, `record`, `review`, `init-project`, and `release`.
- `init-project` generates a release pipeline from the project's answers — publish mode, build steps, and provider — instead of copying a template, and records the result in the root `AGENTS.md` under `publish mode` and `pipeline`.

### Changed

- Skill conflicts are decided by content rather than by name. A skill directory is foreign only when its contents diverge from what the package ships; a file/directory mismatch is preserved instead of blocking the install.
- `release` branches on `publish mode` and `pipeline`, reading them from `AGENTS.md`. Sections written before those fields existed are still handled: the mode is inferred from the prose and the CI file, and the package field is read as either `package` or `npm package`.

[0.19.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.18.0...v0.19.0
[0.18.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.17.0...v0.18.0
[0.17.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.16.2...v0.17.0
[0.16.2]: https://gitlab.com/abmach/drawbore/-/compare/v0.16.1...v0.16.2
[0.16.1]: https://gitlab.com/abmach/drawbore/-/compare/v0.16.0...v0.16.1
[0.16.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.15.0...v0.16.0
[0.15.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.14.0...v0.15.0
[0.14.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.13.0...v0.14.0
[0.13.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.12.0...v0.13.0
[0.12.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.11.1...v0.12.0
[0.11.1]: https://gitlab.com/abmach/drawbore/-/compare/v0.11.0...v0.11.1
[0.11.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.10.0...v0.11.0
[0.10.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.9.0...v0.10.0
[0.9.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.8.3...v0.9.0
[0.8.3]: https://gitlab.com/abmach/drawbore/-/compare/v0.8.2...v0.8.3
[0.8.2]: https://gitlab.com/abmach/drawbore/-/compare/v0.8.1...v0.8.2
[0.8.1]: https://gitlab.com/abmach/drawbore/-/compare/v0.8.0...v0.8.1
[0.8.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.7.0...v0.8.0
[0.7.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.6.0...v0.7.0
[0.6.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.5.3...v0.6.0
[0.5.3]: https://gitlab.com/abmach/drawbore/-/compare/v0.5.2...v0.5.3
[0.5.2]: https://gitlab.com/abmach/drawbore/-/compare/v0.5.1...v0.5.2
[0.5.1]: https://gitlab.com/abmach/drawbore/-/compare/v0.5.0...v0.5.1
[0.5.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.4.0...v0.5.0
[0.4.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.3.1...v0.4.0
[0.3.1]: https://gitlab.com/abmach/drawbore/-/compare/v0.3.0...v0.3.1
[0.3.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.2.1...v0.3.0
[0.2.1]: https://gitlab.com/abmach/drawbore/-/compare/v0.2.0...v0.2.1
[0.2.0]: https://gitlab.com/abmach/drawbore/-/compare/v0.1.2...v0.2.0
[0.1.2]: https://gitlab.com/abmach/drawbore/-/compare/v0.1.1...v0.1.2
[0.1.1]: https://gitlab.com/abmach/drawbore/-/compare/v0.1.0...v0.1.1