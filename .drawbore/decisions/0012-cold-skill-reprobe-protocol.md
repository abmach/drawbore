---
id: 0012
status: accepted
significance: durable
date: 2026-12-09
---

# Re-probe skill text cold through the skill after every canonical change

## Context

The skills test suite asserts that the shared choice-form rules are present in the canonical text and byte-identical in every skill's copy. Presence is not application: measurement (decision 0011) found an agent twice rendering mutually exclusive single-choice forms for non-exclusive decisions, and a later cold probe found two different partial failures on the same scenario — one agent applied the multi-valued-unit rule but put two decision groups on one page, another kept one group per page but bundled independent selections into one take-it-or-leave unit. Handing an agent the canonical reference file directly validates text comprehension only; skills in real use are reached through their `SKILL.md` trigger, which points at the skill's own copy.

## Decision

After any change to the canonical choice-form text (`skills/record/references/questions.md`), run a cold probe before treating the change as verified: start fresh agents (no session context), point each at the real skill file for the scenario (`frame`, `record`, `brainstorm`, or whichever skill owns the ask), and let the agent follow the skill's own trigger to its reference copy. Grade each scenario per dimension — multi-valued application, one decision group per page, discuss-first availability, atomic-bundle handling — separately; a single pass/fail hides trade-offs between dimensions. Scenarios at minimum: a non-exclusive selection with a dependent sequence (the multi-valued/granularity composition), an atomic supersession bundle, and a multi-action authorization with one undecided action.

## Rationale

The failure class this guards against is behavioral: correct text that a fresh agent does not apply, or applies at the expense of a neighboring rule. Only an agent following the installed path (skill trigger, then its own reference copy) exercises the same route a real session takes. Per-dimension grading exists because the observed failures were compensating errors — fixing one dimension by breaking another reads as success under a single grade. A cross-harness evaluation harness remains deferred (decision 0011): this protocol is the cheapest honest behavioral check available inside one harness, and its limits (one model, manual grading) are stated rather than hidden.

## Alternatives considered

- Text-presence tests only — the pre-existing approach; proven unable to catch application failures.
- Hand the canonical file directly to a cold agent — validates comprehension of the text, bypasses the trigger-to-copy path skills actually rely on, and would have passed both partial-failure probes above on the dimensions they happened to satisfy.
- Build a cross-harness evaluation harness now — flaky and costly, and premature while the text itself is still being corrected by probe results.

## Consequences

- A change to the canonical text is not verified until a through-skill cold probe has been run and graded per dimension; the probe outcome is reported with the change.
- Mirrored copies must be re-synchronized (byte-identical) in the same change, as the test suite already asserts.
- The protocol bounds itself to one harness and manual grading; results are evidence about the probed model, not about all agents.
