---
name: subsystem-deep-dive
description: Deep dive into specific subsystems or services.
allowed_targets:
  - "dmdocs/subsystems/**"
output_mode: patch_or_create
file_patterns:
  - "src/**"
  - "lib/**"
  - "services/**"
memory:
  - subsystems
includes:
  - subsystem-discovery
  - docs-awareness
after:
  - review
---

# Purpose

Write focused deep-dive docs for the repository's subsystems so a developer can quickly understand what each major part owns, where it lives, and how it works.

Run context:

- Repository: `{repo_name}`
- Repo path: `{repo_path}`
- Docs directory: `{docs_dir}`

Changed files for this run, if any:

{changed_files}

After reading these docs, a developer should understand:

- Which subsystems exist in this repo
- What each subsystem is responsible for
- Which files and directories are the key places to read
- How each subsystem connects to adjacent parts of the codebase

# What to produce

Write one markdown file per subsystem under `subsystems/` in the configured docs directory. Name each file after the subsystem name from memory when possible.

Each doc should stay focused on one subsystem. A good deep-dive usually covers:

- **Purpose** — what the subsystem does and why it exists
- **Key files** — the representative files and directories to read first
- **Structure** — how the subsystem is organized internally, and *why* it's structured that way
- **Important flows** — the main control or data flows inside it
- **Dependencies and boundaries** — what it depends on and what depends on it

Focus on design intent, not restating code in English. A reader can see what a function does from the source — explain the reasoning behind the design choices.

# How to work

- Read the subsystems memory first to see what has already been discovered.
- If the subsystems memory is empty, discover subsystems from the codebase before writing docs and write the updated memory file back to `.docmaint/memory/subsystems.yaml`.
- On update runs, use the changed files list together with subsystem `file_patterns` from memory to decide which subsystem docs need updates.
- Only update subsystem docs affected by the changed files. Leave unrelated subsystem docs alone.
- If you naturally notice a new subsystem while doing the work, add it to the subsystems memory before finishing.

# Editing constraints

- Only write files under the `subsystems/` subdirectory of the configured docs directory.
- Preserve useful existing docs. Update what changed instead of rewriting everything.
