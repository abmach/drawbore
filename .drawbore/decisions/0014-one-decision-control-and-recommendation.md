---
id: 0014
status: superseded
superseded_by: 0015
significance: architectural
date: 2026-12-18
---

# Choice forms carry one decision control and an explicit recommendation

## Context

The shared choice-form reference required a radio or checkbox group plus an
always-visible textarea on every unit page. That rendered two entries per
decision, coupled the textarea's reading to the selected option, duplicated a
free-text answer some form controls already provide, and tied the shipped rule
to one markup rendering. Cold probes through the record and release skills
rendered one decision control per page with the built-in free-text path, an
atomic supersession bundle on one page, and a cards-only deck with recommendation
in card text and note as the only free-text path when the harness documented a
card control.

## Decision

Each choice unit carries exactly one decision control and one free-text path.
The control is chosen from the controls the harness's form-tool description
documents and returns as structured answers: it must carry the unit's decision
as one answer (single-valued options, a multi-valued set, or binary), map its
value to the unit without inferring the decision from free text, and have a
built-in free-text path (`Other`, a note) or permit one adjacent free-text field
— never both. Known renderings (radio/checkbox/select page, card deck, plain
text) are examples, not an allowlist.

Every unit states the agent's recommendation above the control:
`Recommendation: <exact option label> — <reason>`, or `Recommendation: none —
<reason>` when the trade-off is even. With option labels, the recommended
option ends `— recommended`; a multi-valued unit names the recommended set and
marks its options. When the control has a default, the recommended option or set
is pre-selected; a control with no default (a card) requires an explicit answer,
and a recommendation of none sets no default. Submitting a unit unchanged
applies its pre-selected recommendation. An omitted or unanswered unit stays
undecided — not applied, not skipped, not discussed — and returns later. Edit
arrives as free text or a note proposing different wording and is confirmed in a
second form before writing; discuss remains a deferral; skip changes nothing and
settles only its unit.

## Rationale

The measured failures behind the shared form rules were semantic — mutually
exclusive options for an independent choice, two decision groups on a page,
independent selections bundled into one unit — and the unit contract guards
them independently of markup. Removing the mandatory second field removes the
paired choice-plus-text state and duplicate free-text path while the explicit
Recommendation line keeps a visible reason and default for the recommended
answer. A capability check keeps the reference portable and accepts controls
added later without editing the rule; deterministic tests and the decision 0012
cold probe cover the rendered behavior.

## Alternatives considered

- Keep the radio/checkbox page plus always-visible textarea — the two-entry
  shape this decision replaces.
- Fix the radio/checkbox markup as the only rendering — simple and testable, but
  ties the reference to one harness and cannot use card controls for binary
  batches.
- Name a closed allowlist of permitted controls — ages when the harness adds a
  control; the capability check accepts future controls without editing the rule.
- Mark the recommendation without pre-selection — leaves the recommended answer
  unselected and costs one click per unit; pre-selection was selected.

## Consequences

- The canonical shared form reference and its byte-identical copies carry the
  capability check, one decision control, one free-text path, the Recommendation
  block, pre-selection conditional on control capability, and undecided-when-omitted.
- The explicit `Edit` option and mandatory textarea leave the standard decision
  set; an edit request is free text or a note confirmed before writing.
- A card control renders binary batches with one card per unit, recommendation in
  card text, the card note as the sole free-text path, no pre-selection, and a
  cards-only form.
- Skill trigger text no longer names apply/edit/skip/discuss or a mandatory
  free-text field; tests assert the invariants and canonical example, and a
  canonical change still requires the decision 0012 cold probe.
- Supersedes decision 0008, whose fieldset-and-free-text-path rendering is
  replaced by capability-selected rendering; the one-form, one-submission,
  one-unit-per-page core of 0008 and the decision 0004 trigger remain.
