# Project conventions

Drawbore keeps a repository's durable context together: purpose, principles, decisions, current behavior, and the portable skills that work from them.

## Release

- package: `drawbore`
- mirror: `github.com/abmach/drawbore`
- package shape: node-lib (CLI)
- build needed before release: no
- version stamps: `package.json`
- dogfooded install: `.drawbore-install.json` must match `package.json`; refresh it with `node bin/drawbore.js update` after the bump. `test/dogfood.test.js` fails when it drifts.
- publish targets: npm
- publish mode: staged
- pipeline: `.gitlab-ci.yml`
- files whitelist notes: ship only the CLI, runtime modules, skills, templates, and documentation needed by consumers
- verify after release: `npm view drawbore@<version>`, `https://cdn.jsdelivr.net/npm/drawbore@<version>/README.md`

<!-- drawbore:start -->
## Drawbore

This project uses `.drawbore/` as its curated, durable project context. Drawbore installs portable skills into the agent harness; use the `brainstorm`, `discover`, `recall`, `frame`, `record`, `review`, `init-project`, and `release` skills where the task calls for them.

Durable context is written for a reader who is capable and has none of the author's implicit knowledge — the next session, which reads `.drawbore/` and nothing else. Ground each statement in evidence the entry carries, do not use session-dependent phrasing such as "as discussed" or "same as before", define terms the reader cannot resolve, and state conditions completely. This is completeness, not simplification: keep the detail and the project's vocabulary.

Before implementing a feature, bug fix, refactor, design change, or other technical change, consult the relevant project context, glossary and canonical terms, principles, decisions, current behavior, technical choices, and active Change Briefs. If purpose, scope, or a boundary is materially ambiguous, or the request conflicts with a recorded principle, decision, term, or boundary, collaborate with the developer to resolve it before implementation.

At session start, when `.drawbore-install.json` exists, run `drawbore status --json` (or `npx drawbore status --json` / `bunx drawbore status --json` when the CLI is not installed locally); the command exits 1 when outdated or drifted, so read its JSON output. If it reports an outdated install, present a rendered form with the installed and latest versions, the update command, and its effect; on approval run `npx drawbore@latest update` or `bunx drawbore@latest update` using the developer's package manager, show the diff, and do not commit. If the result is `unknown` (offline), continue without blocking. When `drawbore` is declared in `package.json`, include an optional choice to bump the declared dependency with the detected package manager.

After completing work, reconcile the implementation and verified behavior with durable project context. Offer specific evidence-backed updates and wait for explicit **apply** or approval of edited wording; **skip** or no decision leaves the record unchanged. If no durable consequence changed, explicitly state **No record update needed**. Never silently change curated project truth.
<!-- drawbore:end -->
