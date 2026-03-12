---
name: docs-awareness
description: Reduce duplication across docs by cross-referencing and using durable code references.
---

# Awareness of existing docs

Before writing, read the other files already present in the docs directory. If a concept is already explained in detail in another doc, do not re-explain it. Instead, write a short summary and reference the canonical location, like:

> See [architecture.md](architecture.md) for the full component breakdown.

Use relative Markdown links between docs files.

# Code references

When referencing source code, use function names, type names, or file paths — not line numbers. Line numbers change with every edit and make docs misleading after the next commit.

Good: "`loadConfig()` in `src/config.ts`"
Bad: "`src/config.ts:22-28`"

# Link style

Use relative paths for all links — both to other docs and to source files. Do not use absolute filesystem paths like `/Users/someone/project/src/foo.ts`.
