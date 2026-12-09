# Single-source the shared choice-form text and cover it deterministically

## Purpose

Every Drawbore skill ends a choice turn in a rendered form, and each skill
restates the form rules in its own words. Measurement in the session that
produced decision 0011 showed the restatements drifting in consequential
details: the field budget (at most 7 fields, at most 3 heavy fields per page)
exists only in `skills/record/references/questions.md` and is linked by no
other skill; no restatement says when a unit's answer may be multi-valued, so
non-exclusive decisions were twice rendered as single-choice and had to be
corrected by the developer; the rule for dependent edits (apply all or none)
does not say how an atomic bundle maps to form pages; and the
apply/edit/skip options offer no way to say "discuss this first" except the
harness's unstructured free-text fallback. The skills test suite asserts the
rule's phrases are present in five of the eight form-rendering skills, which
cannot catch any of these failures.

This change gives the shared form rules one canonical text, ships a copy of
it inside every skill that renders forms, adds the missing rules (multi-valued
units, atomic bundles, a discuss-first option, collateral-defect repair), and
extends the deterministic tests to every form-rendering skill. A cross-harness
evaluation harness is not built; decision 0011 defers it until deterministic
coverage exists.

## Scope

- **Canonical shared text.** `skills/record/references/questions.md` remains
  the canonical statement of the choice-form rules and gains: the
  multi-valued-unit rule (a unit whose options are independent may be a
  checkbox group selecting several, submitted as one unit's answer); the
  atomic-bundle rule (dependent edits — such as a decision, its superseded
  predecessor, the amended artifact, and the index correction — are one
  decidable unit on one page, one fieldset with one apply/edit/skip/discuss
  group, applied all-or-none); the discuss-first option (below); and the
  collateral-defect rule (an agent amending a record repairs mechanically
  decidable defects in the edited entry — a dead relative link, an index
  title that contradicts the record it names — and names each repair in the
  proposal, so the developer approves it with the amendment).
- **Discuss-first option.** Every apply/edit/skip choice group gains a fourth
  option, discuss first: it defers that unit for conversation. It is neither
  consent (apply), nor a wording revision request (edit), nor a permanent
  rejection (skip): the submitted form's other units are still settled as
  answered, and the deferred unit is re-presented in a later form after the
  discussion. On an atomic bundle, discuss defers the whole bundle. Without a
  form tool, the plain-text equivalent is a reply asking a question about that
  unit, which stops the turn like any other unit.
- **Mirrored copies.** Each of the seven other form-rendering skills
  (`brainstorm`, `discover`, `frame`, `init-project`, `recall`, `release`,
  `review`) ships a byte-identical copy of the canonical text under its own
  `references/questions.md`, and its `SKILL.md` replaces the duplicated
  form-rule paragraphs with the trigger statement plus an instruction to read
  its copy before asking. Copies travel inside the skill directory, so a
  `--skills` subset install remains self-contained. No build or generation
  step is introduced, and no skill depends on a sibling skill's files.
- **Deterministic coverage.** `test/skills.test.js` extends its form-skill
  coverage from five skills to all eight, asserts every mirrored copy is
  byte-identical to the canonical text, and asserts the consequential rules
  (field budget, multi-valued units, atomic bundle as one page, discuss-first
  option, collateral-defect repair) are present in the canonical text.
- **Dogfood refresh.** After the skills change, `node bin/drawbore.js update`
  refreshes this repository's `.omp/skills/` install, as the dogfood test
  requires the shipped and installed trees to match.

## Non-goals

- No cross-harness or cross-model evaluation harness (decision 0011 scopes
  this route to deterministic coverage first, and a harness now would be
  built before the text it would evaluate is stable).
- No build-time generation of skill files, and no reduction of the shared
  text to a link into another skill: subset installs (`--skills`) must not
  depend on files of skills that were not selected.
- No checker changes, no new skills, no new CLI commands, and no
  harness-specific form adapters; the shared text stays provider-neutral.

## Change points

- **Skills surface** — seven new `skills/*/references/questions.md` copies;
  `SKILL.md` edits in the seven skills (duplicated paragraphs replaced by
  trigger plus read-before-asking instruction); canonical text gains four
  rules in `skills/record/references/questions.md`.
- **Test surface** — `test/skills.test.js` coverage extends to all eight
  skills, including byte-identity of mirrored copies against the canonical
  text.
- **Installed dogfood tree** — `.omp/skills/` refreshed via `drawbore update`
  so the shipped and installed trees match.
- **Documentation** — `.drawbore/system.md` Skills section updates at
  settlement to state the mirrored-copy arrangement and the discuss-first
  option.

## Acceptance

- `test/skills.test.js` fails if any `skills/*/references/questions.md` copy
  differs from `skills/record/references/questions.md`, and passes when all
  eight form-rendering skills carry the copy and read-before-asking
  instruction.
- The canonical text states all four rules — field budget, multi-valued
  units, atomic bundle as one page, discuss-first option distinct from
  apply/edit/skip and from unstructured free text, collateral-defect repair
  named in the proposal — and a test asserts each is present.
- No `SKILL.md` retains a duplicated multi-sentence restatement of the form
  rules; each keeps only its trigger statement and the instruction to read
  its copy before asking (checked by the same suite's assertions on the
  removed duplication, or by inspection of the diff).
- A subset install simulation (installing one skill alone into a temp
  location) still yields a skill directory containing its `references/`
  copy, so the skill remains self-contained.
- Full `node --test` passes, including the dogfood test after the `.omp`
  refresh, and `drawbore check --strict` passes on this repository.

## Decisions

- [0011 — Gate new capabilities on measured agent-behavior failures](../decisions/0011-evidence-gated-capabilities.md)
