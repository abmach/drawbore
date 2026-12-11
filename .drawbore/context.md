# Project Context

## Purpose

Durable, curated project context for AI-assisted software development. Drawbore keeps a repository's purpose, principles, decisions, current behavior, and technical choices in one place, and installs portable skills into the agent harness so work consults and reconciles that context.

## Scope

- Durable context (`.drawbore/`), portable skills, structural checks, consent-aware installation, provider-neutral operation.
- No forge, registry, or CI provider assumptions; no language-specific build setups; no lock-in to one agent harness.

## Architecture and relationships

- **`bin/drawbore.js`** — CLI: `install` (interactive or flags), `update` (`--dry-run`, `--check`, `--force`), `check` (`--json`, `--strict`, `--fix`), and `uninstall` (`--dry-run`, `--purge`). One install scope: the project root, recorded in a tracked `.drawbore-install.json`.
- **`lib/`** — the installer is split by concern: `constants.js` (harness locations, instruction files, marker filenames), `fs-utils.js` (filesystem primitives, `InstallTargetError`), `marker.js` (`.drawbore-install.json` read/validate/write), `skills.js` (skill copy, drift, removal, ownership), `instructions.js` (instruction-block splice), `notebook.js` (`.drawbore/` create/purge), `project.js` (project discovery, package data). `index.js` re-exports the public API unchanged.
- **`lib/checker.js`** — structural linter over `.drawbore/` records.
- **`lib/prompts.js`** — interactive UI (checkbox prompts, readline fallback).
- **`templates/`** — notebook and instruction templates shipped to consumers.
- **`skills/`** — eight portable skills shipped to consumers.