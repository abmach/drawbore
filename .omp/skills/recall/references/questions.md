# How to ask: one unit per page

Every skill ends a choice turn in a rendered form (decision 0015). This file
defines the unit contract, how harness controls qualify, and how answers are
read. The renderings are examples, not an allowlist.

## Exploration and choice turns

A **choice turn** asks the developer to settle a decision whose answer will be
recorded, acted on, or used to scope work — applying a record or finding, a
scope question, an authorization, or selecting among candidates that become an
artifact. It ends in a rendered form.

An **exploration turn** presents alternatives for reaction while the framing is
still open — comparing approaches, testing assumptions, asking what the
developer thinks. It **stays in conversational prose** even when it lists
options; it is not a ballot and does not render a form, and the reply does not
settle a unit. End it with an open question inviting constraints, examples, or
a different framing. Options in an open exploration are discussion material;
once they are stable and the answer will settle a unit, the turn is a choice
turn.

## The rule

**One form carries all pending decidable units at once, with one unit per page.**
A unit is one decision the developer can take or refuse as a whole, with the
proposal, evidence, target, recommendation, and cost visible on its page.

| Unit kind | Example |
| --- | --- |
| One record | glossary entry, principle, decision, current-behavior line |
| One finding | review item with `path:line`, severity, effort, fix |
| One scope question | purpose, boundary, change point, acceptance condition |
| One release action | commit, push, tag |
| One scaffolding answer | package name, repository path |

Six glossary entries, eleven findings, and six discovery artifacts are six,
eleven, and six units.

A **multi-valued** unit is one checkbox group whose independent options share
one answer (the chosen set). Split into separate units only when parts can be
decided independently. When unsure whether options interfere, treat the unit as
single-valued and let free text override: *which* improvements to pursue is one
checkbox unit; *in what sequence* is the next page's unit with its own control.
A second decision control on a page is a second unit.

Discuss-first **cannot be a value inside a checkbox group**: selected values
are the answer. On a multi-valued unit, discuss by clearing the selection and
saying so in free text, or ask a separate preceding discuss unit.

**Every single-valued decision control carries an explicit `Discuss first`
option.** A control that cannot carry one (a binary card) reaches discuss
through its note or a separate preceding discuss unit.

## One form, one submission

- Put every pending unit in **one form** — one `<form>` for an HTML tool or one
  card deck.
- In an HTML tool, each unit is a **top-level `<fieldset>`**; a tabbed harness
  shows one tab per fieldset plus Review, and a field outside the fieldsets is
  another tab. A card control shows one card per unit in one deck.
- Every control has a unique `name`; context stays inside its fieldset or card.
- Let the developer review and submit in one interaction. Never emit multiple
  `<form>` elements — only the first is consumed. Never mix card and non-card
  controls in a cards-only tool.

## Page order and map line

Order units highest-priority first. Every page opens, above everything else in
its fieldset or card, with one prose line:

```
Scope question 2 of 7 · 5 remaining · purpose
```

It carries position, remaining count, and unit name.

## The unit page

Every page has the same shape:

1. the map line as legend, first paragraph, or card's first line;
2. the proposal, evidence, target, recommendation, and consequence class as
   text above the decision control;
3. exactly one decision control — a second control is a second unit;
4. one free-text path — the control's built-in answer, or one adjacent field.

Everything the skill already knows is context inside the relevant unit, never
re-asked as a field. Keep reports and supporting detail in the surrounding
message; each page carries its own proposal, evidence, target, recommendation,
and consequence. A ranked table of findings with one checkbox per row is eleven
units wearing one form: the table belongs to the report, the fieldsets or cards
to the decisions.

**Labels carry text, never summaries.** A label states the option in the words
that will be used if chosen — the record's wording, the finding's actual claim —
never "apply", "yes", or a truncation. When the option is a record's text,
repeat it in the label or directly after the control.

**One free-text path per unit** — the tool's built-in answer (`Other`, a note)
or, when it supplies none, one adjacent field labelled for replacement wording
or a question; the selected option or verdict decides the reading.
Never add a second free-text field beside a control that already supplies one.

**Field budget:** at most 7 fields per page (checkbox group, radio group, text
input, textarea, select, or card control), and at most 3 heavy fields (checkbox
group with more than three choices, select with more than five options, or
textarea). A page over budget is two units; split it, do not shrink labels.

## Recommendation and pre-selection

- Every unit states above its control
  `Recommendation: <exact option label> — <one-sentence reason>`, or
  `Recommendation: none — <reason>` when the trade-off is even or evidence does
  not favor one option. Ground it in the proposal and evidence; never
  manufacture a preference.
- Where options have labels, the recommended label ends `— recommended`; a
  multi-valued unit names the recommended set and marks each option in it. A
  control without per-option labels (a card) states the recommendation in the
  unit text, including the card text.
- **Pre-select the recommended option**, or recommended set, only for a **local** unit
  — one where accepting changes repository file content in place and can be
  undone by editing it: a record entry, glossary or principle
  wording, scope text, or source file. For a **consequential** unit — one that
  records history, touches a remote, registry, or service, deletes content, or
  is hard to undo (commit, push, tag, publish, or deletion) — leave the
  recommended option unchecked, state the recommendation, mark it `— recommended`,
  and **require an explicit answer**. A recommendation of none sets no default;
  a control with no default (a card) requires an explicit answer.
- With a pre-selected option, the prompt says submitting unchanged applies the
  recommendation; without one, it says an answer is required. A pre-selected
  recommendation submitted unchanged is a default, not an explicit choice.
- An unanswered unit is omitted and stays **undecided** — not applied, not
  skipped, not discussed. Re-present or ask about it later; silence is not
  consent.

## Choosing the control

Read the **harness's form-tool description** first: which controls render, what
answer shape each returns, and whether it accepts structured units, validates,
or reports a render. If it **accepts a unit as structured data** — context,
options, selection kind, recommendation, consequence, free-text request — supply
those values and let it render; the rules here still bind. With HTML only, use
any documented control that passes every check below:

- carries the unit's decision as one answer — single-valued choice, multi-valued
  set, or binary decision;
- returns a structured value mappable directly to the unit without inferring
  from free text;
- has a free-text path of its own (`Other`, a note) or permits exactly one
  adjacent free-text field, never both;
- marks the recommendation on an option where options have labels, and sets it
  as the default where a default exists; otherwise the recommendation stays in
  the unit text and the answer is explicit.

Never hand-build a widget the tool does not document, render, or parse — no
invented widgets, scripts, or styles. A documented control that passes these
checks is usable without editing this file.

Harness capabilities and fallbacks:

- **Structured units:** supply the fields; do not embed HTML.
- **A note attached to the choice:** when a control returns the choice and note
  together, one answer carries both. A comment or question leaves the choice
  intact; wording that changes the proposal turns Apply into an edit request
  (write only after confirming the revision); a note with Discuss first gives
  the discussion topic. When the control returns one scalar — the chosen option
  or typed text — the built-in free text **replaces the selection** and is read
  under "Answers" below. Do not add a second field beside it.
- **Answer provenance:** when the tool reports whether a pre-selected answer
  was left as the default or chosen explicitly, treat it as the submitted
  answer and report which recommendations were applied unmodified. Otherwise,
  say the submitted form applied the pre-selected recommendation; do not claim
  the developer explicitly chose a default.
- **Validation and preview:** fix every reported validation issue before
  showing the form. When a preview or render report exists, use it to check map
  lines, labels, recommendation marks, defaults, and free-text paths. When
  neither exists, check the control conditions and unit shape yourself.

## Known renderings (examples, not an allowlist)

### HTML form tool with a radio group

```html
<form>
  <fieldset>
    <legend>Scope question 2 of 7 · 5 remaining · glossary: "Change Brief"</legend>

    <p><strong>Proposal.</strong> New glossary entry under <code>.drawbore/glossary.md</code>:</p>
    <pre><strong>Change Brief</strong>:
    Transient scope record under .drawbore/work/, shaped by frame and settled
    after acceptance.</pre>

    <p><strong>Evidence.</strong> frame skill line 41 and record skill line 97 both
    describe the artifact; no glossary entry names it yet.</p>

    <p><strong>Recommendation.</strong> Apply as proposed — defines the term frame
    and record already use, without renaming an existing one.</p>

    <p>Apply as proposed is pre-selected as the recommendation; submitting this
    unit unchanged applies it. Skip or discuss first, or write replacement
    wording or a question under Other.</p>
    <label><input type="radio" name="glossary_entry_2" value="apply" checked> Apply as proposed — recommended</label>
    <label><input type="radio" name="glossary_entry_2" value="skip"> Skip — leave glossary.md unchanged</label>
    <label><input type="radio" name="glossary_entry_2" value="discuss"> Discuss first — do not decide this unit yet</label>
  </fieldset>
</form>
```

The built-in `Other` answer is the free-text path; do not add a textarea. A
checkbox group uses the same prompt and recommendation line with checkboxes,
marks each recommended option, and pre-selects the recommended set when local.
When the tool supplies no built-in answer, add exactly one adjacent field, for
example `Replacement wording (edit), or the discussion topic (discuss first)`.

### Card deck

A card control returning one verdict plus an optional note per card (`booldeck`
in the ask tool) renders binary units:

- one card per unit in one **cards-only** form; card text carries the map line,
  proposal, evidence, and `Recommendation: ... — recommended — <reason>`;
- one yes/no pair for the whole deck, so use it only for homogeneous binary
  decisions (approval: yes = apply, no = skip); exact wording stays in each card;
- the note is the only free-text path: comment/question keeps the verdict,
  replacement wording is an edit request confirmed before writing, a topic
  defers the unit;
- a card has **no pre-selected state**; the answer is explicit and the
  recommendation remains in the card text;
- skipping a card omits it — **undecided**, **not the unit's `Skip` outcome**. A
  skipped card whose note gives a topic is a discuss-first request when notes
  return on skipped cards; otherwise ask a preceding discuss unit;
- do not mix cards with radio, checkbox, or select units when the control is
  cards-only.

## Answers

- **Apply** approves exactly the displayed text above the control — not a
  paraphrase or summary — including a pre-selected local recommendation. An
  attached note with different wording is an edit request: show the revision
  and write only after explicit approval. A comment or question does not change
  approval.
- **Edit** is a request for different wording, never consent to write. Collect
  edit requests, then show revised proposals in a second form with only those
  revisions, one unit per page, and obtain approval before writing. This
  follow-up happens only when an edit was requested.
- **Skip** changes nothing and settles only that unit. Never delete a file
  because its unit was skipped.
- **Discuss first** defers the unit: neither consent nor rejection. Other units
  settle; nothing is written for it; discuss and re-present later. The developer
  states the **discussion topic** in the unit's free-text path when the control
  carries one; an explicit Discuss first with no text starts the discussion, and
  the agent asks for the topic if none is given. When discuss is selected, or a
  built-in `Other` replaces the option value, read text as the discussion topic
  (or question). Discuss is an explicit option, not the free-text fallback.
- A **free-text answer** that is not an option is read as that unit's answer and
  confirmed like an edit. With a choice and attached note returned separately,
  the choice decides. When built-in `Other` replaces the selection, wording
  that changes the proposal is an edit request; a question or deferral is a
  discussion request. If ambiguous, ask before acting. Free text never writes on
  its own.

### Atomic bundles

Dependent edits — a new decision, the record it supersedes, the current-truth
artifact it amends, and the index correction — are **one unit on one page**: one
fieldset or card with every dependent edit and one decision control. The bundle
applies all-or-none; no per-edit answer; discuss defers the whole bundle.

### Amending a record

Mechanically decidable defects in an amended entry (a relative link whose target
does not exist, an index title contradicting its record) are repaired in the
same proposal and named in its text so approval covers them. Defects elsewhere
in the notebook are untouched unless the proposal names them.

## When there is no form tool

Ask in plain text and stop until the developer answers: one unit per message,
map line first, proposal, evidence, and recommendation above the question, and a
line inviting wording in the developer's own words. Exploration stays prose.

## What never changes

- The form is mandatory on a choice turn (decision 0015); exploration stays
  prose and pagination is not a way around the trigger.
- A skill's own limit on how many questions it asks still governs; one unit per
  page is not permission to ask twice.
- The developer's exact wording wins over the skill's draft.
- An answer approves only its unit; batching never turns one answer into consent
  for another. An omitted unit is undecided.
- A pre-selected recommendation submitted unchanged is a default, reported as
  such; the recommendation is a proposal, only the developer's answer settles
  a unit. Discuss first settles nothing and returns in a later form.
