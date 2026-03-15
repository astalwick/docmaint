---
name: repo-summary
description: Quick TL;DR and onboarding summary for the repository.
allowed_targets:
  - "dmdocs/overview.md"
output_mode: patch_or_create
file_patterns:
  - "**"
includes:
  - update-aware
  - docs-awareness
after:
  - review
---

# Purpose

Produce a concise overview document that answers the essential questions a new developer has when they first encounter a repository:

Run context:

- Repository: `{repo_name}`
- Repo path: `{repo_path}`
- Docs directory: `{docs_dir}`

Changed files for this run, if any:

{changed_files}

- What is this project and why does it exist?
- What does it do at a high level?
- What language/framework/stack does it use?
- How is the code organized (top-level directory structure)?
- How do I set it up and run it?
- How do I run the tests?

# What to produce

Write a single `overview.md` file. Keep it short — ideally under 200 lines. This is a TL;DR, not a deep dive.

Suggested sections:

- **What this is** — one or two paragraphs explaining the project
- **Stack** — language, framework, key dependencies
- **Project structure** — brief description of the top-level directories and what they contain
- **Getting started** — setup, build, and run instructions
- **Testing** — how to run tests
- **Key entry points** — where to start reading the code

# How to write

- Read the README, package manifest, entry points, and top-level directory structure.
- Be specific — reference actual paths, commands, and file names from this repo.
- Write for someone who has five minutes to understand what this repo is about.
- Skip sections that don't apply (e.g., no "Testing" section if there are no tests).

# Editing constraints

- Only write `overview.md` under the configured docs directory.
- When updating, prioritize areas affected by the changed files, but if you notice something in the existing doc that is clearly wrong, missing, or confusing, fix it.
- Don't rewrite sections that are already correct and clear. Every change should make the doc more helpful to a developer encountering the repo for the first time.
