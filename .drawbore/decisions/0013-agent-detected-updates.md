---
id: 0013
status: accepted
significance: architectural
date: 2026-12-17
---

# Agent-detected updates use a read-only status command and a root cache

## Context

AI agents work in repositories with copied Drawbore skills and an installed instruction block. `drawbore update` refreshes skills from the running package only, and `drawbore update --check` compares skill files against that running package. Neither compares the install marker's `version` with the latest approved package, so an agent has no reliable signal that the install is outdated. Running an older CLI against a newer marker could also downgrade skills and the marker.

## Decision

Add a read-only `drawbore status [--json] [--offline]` command. It reports the installed version from `.drawbore-install.json`, the latest engine-compatible `drawbore` version, skill drift, instruction-block drift against the running package's template, cache age, and the registry source (`network`, `cache`, or `unknown`). It exits 1 when outdated or drifted and 0 when current or unknown.

Cache the latest-version result for 24 hours in `.drawbore-update-check.json` at the repository root. `install` and `update` add the file to `.gitignore`, including `--no-notebook` installs; `uninstall` removes the cache and its ignore rule. `status` writes the cache only when the file is ignored and never modifies the install marker or tracked files.

Add a no-downgrade guard to `drawbore update`: when the marker's `version` is newer than the running package, refuse unless `--allow-downgrade` is passed.

Update the installed Drawbore instruction block to tell agents to run `drawbore status --json` at session start when `.drawbore-install.json` exists. When the result is outdated, the agent presents a rendered form with the installed and latest versions, the update command, and its effect; on approval it runs `npx drawbore@latest update` or `bunx drawbore@latest update` using the developer's package manager, shows the diff, and does not commit. When `drawbore` is declared in `package.json`, the form also offers an optional dependency bump.

## Rationale

A separate status command keeps read-only detection distinct from `update`, whose existing `--check` remains the local skill-drift check. The root cache works with `--no-notebook` installs and avoids writing ephemeral check state into the tracked install marker. The no-downgrade guard protects a newer install from an older local CLI. Agent-gated updating preserves developer consent and avoids auto-committing tracked files.

## Alternatives considered

- Extend `update --check` with `--remote` — overloads `update` and mixes local and remote check modes; not chosen.
- Store the cache in `.drawbore-install.json` — dirties a tracked file on every check and mixes cache state with install ownership; not chosen.
- Store the cache under `.git` — awkward with worktrees and gitfiles; not chosen.
- Auto-apply updates without prompting — modifies tracked files without consent; not chosen.
- Harness session-start hooks — provider-specific; the instruction block is portable; not chosen.
- Package-managed or symlinked skills — a larger migration that changes the copy/hash/local-edit model; not chosen.

## Consequences

- `drawbore status` is a new read-only command with `--json` and `--offline`; `drawbore update` gains `--allow-downgrade`.
- `.drawbore-update-check.json` is an ignored root cache with a 24-hour TTL; `install`/`update` maintain its `.gitignore` rule and `uninstall` removes it.
- The installed instruction block triggers a session-start status check and an agent-gated update form.
- Tests cover status output and exit codes, cache behavior, downgrade refusal, and cache ignore cleanup.
