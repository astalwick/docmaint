---
name: docs-index
description: Generate a table of contents and reading guide for the docs directory.
allowed_targets:
  - 'dmdocs/README.md'
output_mode: patch_or_create
file_patterns:
  - '*'
---

# Purpose

Produce a short README.md that serves as a table of contents and reading guide for the generated documentation.

Run context:

- Docs directory: `{docs_dir}`

The files that were just created or updated:

{touched_files}

# What to produce

Write a single `README.md` at the root of the docs directory. It should contain:

- A one-sentence description of what these docs cover
- A **suggested reading order** for someone new to the repo (start with overview, then architecture, etc.)
- A **table of contents** listing every doc file with a one-line description of what it covers

# How to write

- Read every `.md` file currently in the docs directory (including subdirectories).
- Write a one-line summary for each based on its actual content, not its filename.
- Order the reading guide from broadest to most specific: overview first, then architecture, then patterns, then subsystem deep dives, then anything else.
- Keep the whole file under 60 lines. This is a signpost, not another document.

# Editing constraints

- Only write `README.md` at the root of the configured docs directory.
- On update, regenerate the table of contents from the current docs directory contents.
