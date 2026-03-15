---
name: readme
description: User-facing README explaining what the project is and how to use it.
allowed_targets:
  - 'dmdocs/README.md'
output_mode: patch_or_create
file_patterns:
  - '**'
includes:
  - update-aware
  - docs-awareness
after:
  - review
---

# Purpose

Produce a README aimed at **users** of this project — people who want to understand what it does, set it up, and use it. This is not developer documentation. Do not explain code internals, architecture, testing strategy, or how to contribute.

Run context:

- Repository: `{repo_name}`
- Repo path: `{repo_path}`
- Docs directory: `{docs_dir}`

Changed files for this run, if any:

{changed_files}

# What to produce

Write a single `README.md` file. Keep it practical and scannable — ideally under 250 lines.

First, read the codebase to understand what kind of project this is (CLI tool, library, web application, game, service, framework, etc.). Then choose sections that make sense for this project. Not every project needs every section.

**Always include:**

- **What this is** — one or two paragraphs explaining what the project does and why someone would use it. Focus on the problem it solves, not how it's built.

**Include whichever of these are relevant to the project type:**

- **Prerequisites** — what needs to be installed or available before using this project.
- **Installation / Setup** — how to install, deploy, or set up the project.
- **Getting started** — the shortest path from zero to a working example. Show concrete steps, not pseudocode.
- **Usage** — how to use the project day-to-day. For a CLI, this means commands and flags. For a library, this means API examples. For a web app, this means key workflows. Adapt to whatever the project actually is.
- **Configuration** — what can be configured, where config lives, and what the defaults are. Skip if nothing is configurable.
- **API reference** — if the project exposes a programmatic API or HTTP endpoints that users interact with directly, document them briefly or point to where full docs live.

**Include only if clearly applicable:**

- **FAQ or troubleshooting** — common issues and how to resolve them.

Do not invent sections that do not apply. A game engine does not need an "API reference" section. A library does not need a "Deployment" section. Let the project dictate the structure.

# How to write

- Read the project's entry points, public interfaces, config, and any existing README or docs to understand the user-facing surface.
- Write for someone who has never seen the source code and does not plan to. They want to use the project, not develop it.
- Use concrete examples appropriate to the project type. Show actual commands, code snippets, or workflows — not abstract descriptions.
- Do not reference source file paths, function names, or internal module structure. If you need to explain a concept, explain the user-visible behavior.
- Keep the tone direct and informative. No marketing language.

# Editing constraints

- Only write `README.md` under the configured docs directory.
- When updating, prioritize areas affected by the changed files, but fix anything clearly wrong or outdated.
- Do not rewrite sections that are already correct and clear.
