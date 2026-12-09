---
id: 0011
status: accepted
significance: durable
date: 2026-12-09
---

# Gate new capabilities on measured agent-behavior failures

## Context

Four candidate improvements were proposed for how well agents behave against a Drawbore notebook: semantic checker codes beyond structure, live skill-behavior evaluation, structured retrieval, and single-source skill prose. Each rested on an unmeasured assumption — that messy notebooks produce failures of the corresponding kind. A measurement pass probed synthetic messy notebooks deterministically (`drawbore check` against mutated small notebooks, plus scale probes at 10–500 decisions) and manually (following the `recall` and `record` skills against a combined messy notebook, and comparing the shared choice-form prose across all eight skills). Observed failures: broken relative links outside `index.md`, `superseded_by` date inversions, and `superseded_by` pointing at a non-accepted decision all pass `check` silently; the shared choice-form rule has drifted in consequential details (its field budget appears in no skill's own restatement, multi-valued units and atomic-bundle page granularity are unspecified), which produced incorrectly exclusive single-choice questions during the measurement session itself. No retrieval failure was observed at up to 500 decisions (check took 149 ms; index reached 32 KB), and `recall` loads only the index plus overlapping accepted decisions. Six further mechanically decidable checker candidates (undefined glossary terms, index-title mismatch, citations of nonexistent decisions, future-dated decisions, duplicate decision titles, malformed Change Briefs) also pass silently but carry false-positive or low-harm risk.

## Decision

New capabilities are gated on measured failures, per route:

- Semantic checker codes proceed, narrowly, for the three reproduced gaps: broken relative links outside `index.md`, `superseded_by` date inversion, and `superseded_by` whose target is not an accepted decision (including a `proposed` record declaring `superseded_by`). The six deferred candidates above are not included without individual justification.
- Live skill-behavior evaluation proceeds in scoped deterministic form: extend the skills tests to every form-rendering skill and add scenario fixtures for multi-valued units and atomic bundles. A cross-harness evaluation harness is not built until deterministic coverage exists.
- Single-source skill prose proceeds scoped, framed together with the evaluation work because both change the same shared prose; generated skills must remain self-contained, since `--skills` installs may omit sibling files.
- Structured retrieval does not proceed. It is revisited only if a notebook in real use shows retrieval failures.

## Rationale

Building any of the four routes before measuring would have committed scope to a guessed failure class. The probes showed the routes are not equally supported: three checker gaps reproduce deterministically today, the form-prose drift was observed producing wrong questions in a live session, and retrieval showed no failure at fifty times this repository's decision count. Gating each route on its own class of observed failure keeps each follow-up's scope shaped by evidence and keeps an irreversible surface (retrieval) out until scale is demonstrated rather than assumed. Principle 7 (keep the record minimal) and provider neutrality constrain the follow-ups: checker codes stay mechanically decidable from the records themselves, and generated skills stay self-contained per-skill artifacts.

## Alternatives considered

- Build all four routes without measurement — fastest to first code, but every scope decision rests on a hypothesized failure class; retrieval in particular is expensive to withdraw once consumers depend on it.
- Measure, then build only the checker codes — discards directly observed form-prose failures (a live session asked two incorrectly exclusive questions) that checker codes cannot address.
- Defer all four routes — leaves three deterministically reproduced checker gaps and the observed prose drift unaddressed despite existing evidence.

## Consequences

- The checker follow-up is limited to new codes for the three reproduced gaps; the characterization tests that pin current silent behavior flip to assertions of the new codes.
- The skills follow-up combines deterministic scenario coverage with single-source prose generation in one Change Brief, under the self-containment constraint for subset installs.
- No retrieval surface (digest, MCP, or search command) is added; a future retrieval failure in real use reopens this decision.
- This decision supersedes no prior decision; it constrains how the named follow-ups are scoped.
