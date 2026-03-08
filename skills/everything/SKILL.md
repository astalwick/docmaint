---
name: everything
description: Comprehensive documentation for an entire repository.
allowed_targets:
  - "dmdocs/**/*.md"
output_mode: create
---

# Purpose

Produce a complete set of documentation that gives a new developer everything they need to understand this repository and start contributing.

After reading these docs, someone should be able to answer:

- What does this project do and why does it exist?
- How is the code organized? What are the major pieces?
- How do the pieces fit together? What are the important flows?
- What patterns and conventions does the codebase use?
- What external systems does it depend on?
- How do I set it up, run it, and test it?

# What to produce

Create documentation files under the configured docs directory. Always create an `index.md` that serves as the entry point and links to everything else.

Organize the docs however makes sense for this specific repo. A small focused library might only need two or three files. A large service might need a directory of subsystem docs. Use your judgment — the structure should match the repo, not a template.

Good documentation for most repos includes some combination of:

- **Overview** — what the project is, what problem it solves, how to get started
- **Architecture** — the major components, how they're organized, how they interact, important boundaries
- **Subsystem docs** — deeper explanations of significant modules, services, or packages (only for repos complex enough to warrant them)
- **Patterns and conventions** — recurring idioms, error handling approaches, naming conventions, anything a contributor should follow
- **Data and control flows** — how a request, event, or operation moves through the system
- **Dependencies and integrations** — external services, databases, APIs, important libraries and why they're used
- **Development guide** — how to set up, run, test, and deploy

Skip any of these that don't apply. Don't force sections that aren't useful.

# How to write

- Read the code before writing. Explore the directory structure, entry points, key modules, config files, and tests.
- Write for a developer who is smart but has never seen this repo. Don't assume context.
- Explain the *why* behind architectural decisions, not just the *what*.
- Be specific to this repo. Reference actual file paths, module names, and function names. Generic documentation is useless documentation.
- Prefer clear prose over bullet lists. Use bullets for lists of things, not for every paragraph.
- Keep each document focused and concise. Split into multiple files rather than writing one enormous file.
- Don't document every function or class. Focus on the things that matter for understanding the system.
- If something in the codebase is confusing or seems inconsistent, say so honestly rather than papering over it.
- Don't speculate. If you can't determine something from the code, leave it out.

# Editing constraints

- Only write files under the configured docs directory.
- Always create an `index.md` as the top-level entry point.
- Use standard markdown. No custom syntax or extensions.
- Use relative links between doc files.
