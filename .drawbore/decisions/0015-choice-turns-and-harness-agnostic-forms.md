---
id: 0015
status: accepted
significance: architectural
date: 2026-12-18
---

# Choice turns settle decisions; form capabilities are harness-agnostic

## Context

Decision 0004 made a rendered form mandatory for a turn that asks the developer
to choose. That wording swept open exploration into forms: alternatives
presented for reaction became ballots, and challenges to the framing left the
form and required another one. Decision 0014 fixed one decision control and one
recommendation per unit, but assumed every control exposes a default, did not
define choice-plus-note, answer provenance, validation feedback, or a
structured-unit tool, and pre-selected every recommendation, including
consequential actions. The shared reference ships to harnesses with different
controls and answer shapes; one harness's form tool returns one scalar per group
(chosen option or Other text). Cold probes through the record, release, and
brainstorm skills showed that exploration stays prose, one control per page
holds, local recommendations pre-select, consequential release actions start
unselected, and a probe that omitted an explicit Discuss first option led to the
single-valued rule being stated explicitly and re-probed.

## Decision

- **Exploration and choice turns.** A choice turn asks the developer to settle
  a decision whose answer is recorded, acted on, or used to scope work. An
  exploration turn presents alternatives for reaction while the framing is open
  and stays in conversational prose even when it lists options — not a form, not
  a ballot. Only stable options whose answer settles a unit use a form. All
  eight skills carry the trigger "A turn that asks the developer to settle a
  decision ends in a rendered form, not in prose."
- **Unit contract.** One decision control and one free-text path per unit, the
  explicit `Recommendation:` line with the option marked `— recommended`,
  omitted units undecided, one unit per page, one submission, multi-valued and
  atomic-bundle granularity, and apply/edit/skip/discuss semantics from decision
  0014 remain. Every single-valued decision control carries an explicit
  `Discuss first` option; a control that cannot carry one reaches discuss first
  through its note or a separate preceding discuss unit.
- **Harness capabilities are conditional with explicit fallbacks.** Use a
  structured unit input when the tool accepts units; use a choice-plus-attached
  note when the control returns both (a comment or question leaves the choice, a
  note proposing different wording turns Apply into an edit request confirmed
  before writing, a note with Discuss first gives the topic; a scalar control's
  built-in free-text answer replaces the selection and is classified). Report
  applied defaults when the tool reports answer provenance; never claim a
  default was an explicit choice without it. Fix validation findings before
  showing a form and use a preview or render report when offered; otherwise
  check the unit shape directly. Known renderings remain examples, not an
  allowlist.
- **Pre-selection is local-only.** Pre-select the recommended option or set only
  when accepting it changes repository file content in place and can be undone
  by editing that content. Every consequential unit — one that records history,
  touches a remote, registry, or service, deletes content, or is hard to undo,
  including commit, push, tag, publish, and deletion — stays unselected with the
  recommendation marked and an explicit answer required. A recommendation of
  none sets no default.
- **Context placement.** Keep analysis and supporting detail in the message
  around the form; each page carries the unit's own proposal, evidence, target,
  recommendation, and consequence.

This decision supersedes decision 0004 (its trigger is refined) and decision
0014 (pre-selection and harness capabilities are refined). Decision 0008 is
already superseded through 0014; decisions 0011 and 0012 remain in force.

## Rationale

The reference ships to every harness, so capabilities the harness may not have
must be stated as conditional rules with a usable fallback rather than assumed.
The exploration/choice boundary keeps the mandatory form for settlement turns
while letting design discussion proceed as conversation. Local-only
pre-selection keeps speed for reversible record edits without letting an
untouched form approve commits, pushes, tags, or deletions.

## Alternatives considered

- Keep the "choose" trigger — makes exploratory alternatives into forms.
- Pre-select every recommendation — faster, but applies consequential actions
  without an explicit answer.
- Fix one harness's scalar HTML behavior as the rule — not harness-agnostic and
  retains the two-field shape this contract replaces.
- Require harness changes before updating the reference — blocked on the
  harness; conditional capabilities with fallbacks land now.

## Consequences

- Eight `SKILL.md` triggers carry the settlement wording; `questions.md` and its
  seven byte-identical copies define the exploration boundary, conditional
  capabilities, explicit `Discuss first`, and local-only pre-selection.
- `test/skills.test.js` asserts the trigger, exploration split, capability and
  fallback rules, and the local-only pre-selection rule; a canonical change
  still requires the decision 0012 cold probe.
- A harness that offers structured units, choice-plus-note, provenance, or
  validation gets those behaviors; a scalar harness keeps the free-text
  fallback, and consequential units require an explicit answer in both.
