---
name: subsystem-discovery
description: Discover and record subsystems encountered during documentation work.
memory:
  - subsystems
---

# Purpose

While doing the primary documentation task, keep track of subsystems you encounter and write them to `.docmaint/memory/subsystems.yaml`.

# What counts as a subsystem

Record something as a subsystem when it has a distinct responsibility, spans multiple files, and would benefit from its own documentation page.

Usually worth recording:

- a cohesive feature area
- an infrastructure slice with a clear job
- a module or service boundary that shows up across multiple files

Usually not worth recording:

- a single utility file
- a tiny helper module with no real boundary
- a pattern that cuts across the whole repo instead of owning a specific responsibility

# How to update memory

- Read the current subsystems memory that appears earlier in the prompt.
- While doing the main task, note subsystems you naturally encounter. Do not spend extra time hunting beyond what the primary task already reveals.
- For each new subsystem not already in memory, add an entry with:
  - `name`
  - `description`
  - `key_files`
  - `file_patterns`
- Keep `key_files` representative rather than exhaustive.
- Use `file_patterns` that would match the files belonging to the subsystem.
- Do not rename, split, or reorganize existing subsystem entries just because you would structure them differently.
- Before finishing, write the updated `.docmaint/memory/subsystems.yaml` file if you discovered anything new.
