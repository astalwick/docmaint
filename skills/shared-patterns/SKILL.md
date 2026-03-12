---
name: shared-patterns
description: Document recurring patterns and conventions in the codebase.
allowed_targets:
  - "dmdocs/patterns/**"
output_mode: patch_or_create
file_patterns:
  - "src/**"
  - "lib/**"
includes:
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

# How to write

- Read broadly across the codebase to identify recurring approaches.
- Show concrete code examples (reference specific files and function/type names).
- Explain the *why* behind patterns when it's discernible.
- Be honest — if the codebase is inconsistent about something, say so.
- Skip patterns that are just standard language/framework conventions (e.g., don't document that a Go project uses `if err != nil`).

# Editing constraints

- Only write files under the `patterns/` subdirectory of the configured docs directory.
- When updating, add new patterns and update existing ones. Don't remove a pattern doc unless the pattern no longer exists in the code.
