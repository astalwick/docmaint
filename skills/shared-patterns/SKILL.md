---
name: shared-patterns
description: Document recurring patterns and conventions in the codebase.
allowed_targets:
  - "dmdocs/patterns/**"
output_mode: patch_or_create
file_patterns:
  - "src/**"
  - "lib/**"
memory:
  - coverage
includes:
  - update-aware
  - coverage-discovery
  - docs-awareness
after:
  - review
---

# Purpose

Document the recurring patterns, conventions, and idioms used across the codebase. These are the unwritten rules that a new contributor needs to learn to write code that fits in.

Run context:

- Repository: `{repo_name}`
- Repo path: `{repo_path}`
- Docs directory: `{docs_dir}`

Changed files for this run, if any:

{changed_files}

After reading these docs, a developer should understand:

- What conventions does this codebase follow?
- What patterns are used repeatedly and why?
- How should I handle errors, logging, configuration, etc. in this repo?
- What should my code look like to be consistent with the rest?

# What to produce

Write one or more files under a `patterns/` subdirectory of the docs directory. Create a separate file for each major pattern or convention area.

Examples of patterns worth documenting:

- Error handling approach
- Configuration and environment management
- Naming conventions
- Module/file organization conventions
- Testing patterns
- Logging and observability patterns
- Common data structure idioms

Only document patterns that actually exist in the code. Don't invent conventions that aren't there.

Write at most 5 pattern files per run, focusing on patterns most distinctive to this codebase. Standard language or framework conventions don't need their own docs.

# How to write

- Read the coverage memory first and use the `patterns` entries that have already been discovered.
- If the coverage memory has no useful `patterns` entries yet, discover patterns from the codebase before writing docs and write the updated memory file back to `.docmaint/memory/coverage.yaml`.
- Read broadly across the codebase to identify recurring approaches. On a large codebase, prioritize the most prominent patterns over trying to catalog everything — subsequent runs will fill in more.
- Each pattern doc should answer three questions: (1) when should a contributor use this pattern, (2) why does this codebase prefer it over the obvious alternative, and (3) what does correct usage look like. If a pattern cannot answer all three, fold it into another pattern doc or skip it.
- Show concrete code examples (reference specific files and function/type names).
- Explain the *why* behind patterns when it's discernible.
- Be honest — if the codebase is inconsistent about something, say so.
- Skip patterns that are just standard language/framework conventions (e.g., don't document that a Go project uses `if err != nil`).

# Editing constraints

- Only write files under the `patterns/` subdirectory of the configured docs directory.
- When updating, prioritize patterns affected by the changed files. If you notice an existing pattern doc that is clearly wrong or missing something important, fix it.
- If you naturally notice a new recurring pattern while doing the work, add it to the coverage memory before finishing.
- Don't remove a pattern doc unless the pattern no longer exists in the code.
- Don't rewrite docs that are already correct and clear. Every change should make the doc more helpful to a developer trying to write code that fits in.
