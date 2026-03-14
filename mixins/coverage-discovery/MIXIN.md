---
name: coverage-discovery
description: Discover and record important codebase areas encountered during documentation work.
memory:
  - coverage
---

# Purpose

While doing the primary documentation task, keep track of important codebase areas you encounter and write them to `.docmaint/memory/coverage.yaml`.

# What to record

Use the coverage memory as a lightweight map of what the docs should cover.

Record entries under these sections when they are useful:

- `subsystems` for cohesive parts of the codebase with a distinct responsibility
- `patterns` for recurring conventions or design choices that show up across files

# Section guardrails

## Subsystems

Record something as a subsystem when it has a distinct responsibility, spans multiple files, and would benefit from its own documentation page.

Usually worth recording:

- a cohesive feature area
- an infrastructure slice with a clear job
- a module or service boundary that shows up across multiple files

Usually not worth recording:

- a single utility file
- a tiny helper module with no real boundary
- a pattern that cuts across the whole repo instead of owning a specific responsibility

## Patterns

Record something as a pattern when it is a recurring convention or design choice that a contributor would need to follow in multiple parts of the codebase.

Usually worth recording:

- a repeated error-handling approach
- a repeated file or module organization convention
- a repeated testing style
- a repeated config or data-shape convention

Usually not worth recording:

- a one-off implementation detail
- a standard language feature with no repo-specific convention
- a convention that only appears in one file

# How to update memory

- Read the current coverage memory that appears earlier in the prompt.
- While doing the main task, note important areas you naturally encounter. Do not spend extra time hunting beyond what the primary task already reveals.
- For each new entry not already in memory, add:
  - `name`
  - `description`
  - `key_files`
  - `docs`
- Add `file_patterns` when they would help future update runs narrow what changed.
- Keep `key_files` representative rather than exhaustive.
- Keep `docs` focused on the canonical generated docs for that area.
- Do not reorganize existing entries unless they are clearly wrong or misleading.
- Before finishing, write the updated `.docmaint/memory/coverage.yaml` file if you discovered anything new.
