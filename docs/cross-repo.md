# Cross-Repo Support

## What it is

Skills can have a `scope` of `"repo"` (default) or `"cross_repo"`.

A repo-scoped skill runs once per repository. A cross-repo skill runs once across all repositories, after the per-repo pass is done.

This lets `docmaint` produce documentation that spans multiple services — interaction maps, API contract summaries, cross-service request flows — without trying to shoehorn that work into a per-repo loop.

## How it works

Both `init` and `update` use a two-pass structure:

1. **Per-repo pass.** Run all repo-scoped skills for each repository, same as before.
2. **Cross-repo pass.** Run all cross-repo skills once from the project root, with all repositories in context.

The cross-repo pass writes to the top-level `docs_dir`, not a per-repo subdirectory. This is the natural home for system-level docs like `interactions.md`.

On `update`, a cross-repo skill only runs if its `file_patterns` match at least one changed file across any repository. Repos that had no changed files are excluded from the prompt entirely.

## Defining a cross-repo skill

Add `scope: cross_repo` to the frontmatter:

```yaml
---
name: service-interactions
description: Document how services communicate across repositories.
allowed_targets:
  - 'dmdocs/interactions.md'
output_mode: patch_or_create
scope: cross_repo
file_patterns:
  - 'src/routes/**'
  - 'src/api/**'
  - 'src/clients/**'
  - 'services/**'
  - '*.proto'
  - '*.graphql'
  - 'openapi/**'
---
```

Everything else about the skill — body, `allowed_targets`, `output_mode`, `memory`, `includes` — works the same as a repo-scoped skill.

## What the agent sees

The cross-repo prompt gives the agent a list of all repositories in scope, with paths. On `update`, it also shows changed files grouped by repo.

The agent's working directory is the project root, and all output goes under the top-level `docs_dir`.

## Operator controls

`--skill` works the same way for both scopes. If you name a cross-repo skill, it runs in the cross-repo pass. If you name a repo skill, it runs per-repo.

## When to use cross-repo vs repo scope

Use repo scope (the default) when the documentation is about one repository in isolation — overviews, architecture, subsystem docs, API surfaces.

Use cross-repo scope when the documentation is inherently about relationships between repositories — service interactions, shared data contracts, cross-service request flows, system-level architecture.
