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
  - coverage
includes:
  - update-aware
  - coverage-discovery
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

Write one markdown file per subsystem under `subsystems/` in the configured docs directory. Name each file after the subsystem name from coverage memory when possible.

Each doc should stay focused on one subsystem. A good deep-dive usually covers:

- **Purpose** — what the subsystem does and why it exists
- **Key files** — the representative files and directories to read first
- **Structure** — how the subsystem is organized internally, and *why* it's structured that way
- **Important flows** — the main control or data flows inside it
- **Dependencies and boundaries** — what it depends on and what depends on it

Focus on design intent, not restating code in English. A reader can see what a function does from the source — explain the reasoning behind the design choices.

# How to work

- Read the coverage memory first and use the `subsystems` entries that have already been discovered.
- If the coverage memory has no useful `subsystems` entries yet, discover subsystems from the codebase before writing docs and write the updated memory file back to `.docmaint/memory/coverage.yaml`.
- Write at most 4 subsystem docs per run. Prioritize the largest or most complex subsystems. Use the coverage memory to track which ones still need coverage for future runs.
- Scale your depth to the codebase. If there are many subsystems, prioritize getting each one documented at a useful level over exhaustive detail in any single one. Subsequent runs will refine.
- On update runs, use the changed files list together with subsystem `file_patterns` from coverage memory to decide which subsystem docs need updates. Prioritize subsystems affected by the changes, but if you notice an existing subsystem doc that is clearly wrong or missing something important, fix it.
- If you naturally notice a new subsystem while doing the work, add it to the coverage memory before finishing.

# Editing constraints

- Only write files under the `subsystems/` subdirectory of the configured docs directory.
- Don't rewrite docs that are already correct and clear. Every change should make the doc more helpful to a developer reading it for the first time.
