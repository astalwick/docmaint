---
name: architecture-overview
description: High-level architecture overview for the repository.
allowed_targets:
  - "dmdocs/architecture.md"
output_mode: patch_or_create
file_patterns:
  - "src/**"
  - "lib/**"
  - "services/**"
  - "*.proto"
  - "*.graphql"
includes:
  - update-aware
  - coverage-discovery
  - docs-awareness
after:
  - review
---

# Purpose

Produce a high-level architecture document that explains how the system is structured, what the major components are, and how they interact.

Run context:

- Repository: `{repo_name}`
- Repo path: `{repo_path}`
- Docs directory: `{docs_dir}`

Changed files for this run, if any:

{changed_files}

After reading this doc, a developer should understand:

- What are the major subsystems or modules?
- What are the boundaries between them?
- How do they communicate or depend on each other?
- What are the important data and control flows?
- What are the key architectural decisions and why were they made?

# What to produce

Write a single `architecture.md` file. This should be a mid-length document — enough to explain the architecture, but not a line-by-line code walkthrough.

Suggested sections:

- **System overview** — the big picture in a few paragraphs
- **Major components** — what they are, what they own, where they live in the codebase
- **Component interactions** — how the pieces connect (function calls, events, APIs, shared state)
- **Data flow** — how a typical request or operation moves through the system
- **Key decisions** — notable architectural choices and their rationale (if discernible from the code)
- **External dependencies** — databases, APIs, services, important libraries

# How to write

- Read the source code structure, entry points, module boundaries, and key interfaces.
- Focus on the architecture, not implementation details. Don't document individual functions.
- Reference actual file paths and module names.
- Scale your depth to the codebase. On a small repo, be thorough. On a large repo, prioritize coverage of the major structure over exhaustive detail in any one area — subsequent runs will refine.
- If the architecture is simple, keep the doc simple. Don't inflate a straightforward codebase into something it's not.

# Editing constraints

- Only write `architecture.md` under the configured docs directory.
- When updating, prioritize areas affected by the changed files, but if you notice something in the existing doc that is clearly wrong, missing, or confusing, fix it.
- Don't rewrite sections that are already correct and clear. Every change should make the doc more helpful to a developer reading it for the first time.
