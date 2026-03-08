Here’s a good v1 shape for a `SKILL.md` in this system.

I’d make it readable by humans first, but structured enough that `docmaint` can parse key sections reliably.

## Example: `skills/architecture/overview/SKILL.md`

```md
---
name: architecture-overview
description: Update the repository's architecture overview when major systems, boundaries, or interactions change.
version: 1
task_types:
  - architecture_overview_update
applies_when:
  - public_api_changed
  - module_boundary_changed
  - new_subsystem_detected
  - cross_service_interaction_changed
allowed_targets:
  - docs/architecture/overview.md
required_inputs:
  - plan
  - repo_facts
  - source_files
optional_inputs:
  - existing_doc
  - workspace_context
  - dependency_graph
output_mode: patch_existing
creates_new_files: false
writes_outside_targets: false
---

# Purpose

Maintain a clear, high-level architecture overview for this repository.

This skill should help a reader quickly understand:

- the main subsystems in the repo
- how they relate to one another
- important boundaries and responsibilities
- important data/control flows
- major external dependencies
- architectural conventions worth knowing before editing the code

# When to use

Use this skill when:

- a major subsystem changes
- responsibilities move between modules
- important new services or libraries are introduced
- cross-module or cross-service flows materially change
- the existing architecture doc is stale or incomplete

Do not use this skill for:

- small implementation-only changes
- test-only changes
- narrow endpoint updates better handled by a subsystem doc
- low-level function-by-function documentation

# Inputs

You will receive:

## `plan`

A structured task plan from `docmaint`, including:

- why this doc is being updated
- which files matter
- which sections are likely affected
- constraints on what may be edited

## `repo_facts`

Previously learned documentation-relevant facts about the repo, such as:

- subsystem names
- key responsibilities
- recurring patterns
- known external dependencies
- important architectural invariants

## `source_files`

The code/config/schema files most relevant to this update.

## `existing_doc`

The current contents of `docs/architecture/overview.md`.

## `workspace_context` (optional)

Cross-repo or multi-service context if available.

# Required behavior

1. Read the existing architecture doc first.
2. Preserve useful structure and headings where possible.
3. Update only the sections that are actually affected.
4. Prefer stable architectural truths over transient implementation details.
5. Keep the document concise and navigable.
6. Reflect real responsibilities and interactions shown in code.
7. If unsure, say less rather than inventing detail.
8. Do not rewrite the whole file unless the plan explicitly calls for it.

# Output expectations

The updated document should make it easy to answer:

- What are the major parts of this repo?
- What does each part own?
- How do the parts interact?
- What external systems matter?
- What architectural patterns show up repeatedly?

The document should generally contain these sections if they are relevant:

## Suggested sections

- Overview
- Major subsystems
- Request / event / data flow
- Key dependencies
- Important boundaries and invariants
- Notable patterns and conventions

# Style rules

- Write in Markdown.
- Prefer clear prose over exhaustive detail.
- Use short sections and bullets sparingly.
- Avoid implementation trivia.
- Avoid copying code structure too literally.
- Avoid speculative statements.
- Use repository terminology consistently.
- Prefer explaining responsibilities and interactions over listing files.

# Editing constraints

- Only edit files listed in the plan.
- Do not create new docs unless explicitly allowed.
- Do not modify unrelated sections just to improve wording.
- Do not remove sections unless they are clearly obsolete.
- Preserve internal links and headings when possible.

# Facts to capture

If you discover durable architectural facts, record them for `docmaint` memory.

Examples:

- "Auth subsystem owns token issuance and validation."
- "Session lifecycle spans auth and session-store modules."
- "Redis is a shared dependency for rate limiting and session lookup."

Only capture facts that are:

- stable
- repo-relevant
- useful for future documentation runs

# Verification checklist

Before finishing, check:

- Does the doc still give a quick mental model of the repo?
- Are subsystem responsibilities clearly stated?
- Are important interactions explained?
- Did you avoid drifting into low-level details?
- Did you preserve structure where possible?
- Did you avoid touching unrelated content?

# Failure / defer conditions

Defer or minimize changes if:

- the relevant code is too ambiguous
- the plan appears too broad for the current budget
- there is not enough evidence for a claimed architectural change
- the update really belongs in a subsystem or API-specific doc instead

If deferring, make the smallest safe update and note what remains unclear.
```

---

## Why this shape works

It gives you a few useful properties:

- humans can read and edit it easily
- Claude/Codex can consume it directly
- `docmaint` can parse the frontmatter
- the body carries the workflow logic
- it is more than “just a prompt,” but still simple

## What I’d put in frontmatter

For v1, I’d keep frontmatter pretty minimal:

```yaml
name:
description:
version:
task_types:
applies_when:
allowed_targets:
required_inputs:
optional_inputs:
output_mode:
creates_new_files:
writes_outside_targets:
```

That’s enough for `docmaint` to:

- select the skill
- validate the task
- know which files it is allowed to touch
- know whether this is patching vs bootstrapping

## Another example: `skills/patterns/shared-pattern/SKILL.md`

This one feels a little different because it is about synthesis across the repo.

```md
---
name: shared-pattern
description: Document a recurring architectural or implementation pattern that appears across multiple parts of the repository.
version: 1
task_types:
  - shared_pattern_update
applies_when:
  - recurring_pattern_detected
  - repeated_structure_detected
  - pattern_doc_stale
allowed_targets:
  - docs/patterns/*.md
required_inputs:
  - plan
  - repo_facts
  - source_files
optional_inputs:
  - existing_doc
  - pattern_examples
output_mode: patch_or_create
creates_new_files: true
writes_outside_targets: false
---

# Purpose

Document a reusable pattern that appears in multiple parts of the codebase.

Examples include:

- error handling conventions
- event envelope structures
- retry behavior
- dependency injection style
- repository/service layering
- feature flag usage

# When to use

Use this skill when:

- the same pattern appears in multiple modules/services
- the pattern is important for understanding or extending the repo
- the pattern should be applied consistently by future contributors

Do not use this skill for:

- one-off implementation quirks
- style preferences with no architectural significance
- patterns observed in only one isolated location

# Required behavior

1. Confirm the pattern is genuinely recurring.
2. Name the pattern clearly.
3. Explain where it appears.
4. Explain why it exists.
5. Explain the expected shape or invariants of the pattern.
6. Include concrete examples by naming modules/components, but do not overstuff with code detail.
7. If the pattern is emerging rather than established, say that clearly.

# Output structure

A good pattern doc usually contains:

- What the pattern is
- Where it appears
- Why it exists
- Expected invariants
- How to apply it
- Common mistakes or anti-patterns

# Style rules

- Prefer durable guidance over code-tour narration.
- Explain the pattern in repo-specific language.
- Avoid claiming something is a standard unless the code clearly supports it.
- Keep the pattern document reusable and instructional.

# Facts to capture

Capture stable facts such as:

- "Handlers standardize errors through ErrorEnvelope."
- "All async events use a shared metadata wrapper."
- "Services separate transport, domain, and persistence concerns."
```

---

## How `docmaint` would use this

A run would look something like:

1. planner decides task type is `architecture_overview_update`
2. it selects `skills/architecture/overview/SKILL.md`
3. it loads:
   - frontmatter as machine-readable config
   - body as task instructions

4. it combines that with:
   - plan JSON
   - repo facts
   - target file contents
   - relevant source files

5. it shells out to `claude -p ...`
6. it verifies output against the skill constraints

So the skill file is both:

- a human-editable behavior definition
- and a machine-usable execution spec

## My recommendation for v1

I’d keep each `SKILL.md` to these sections:

- frontmatter
- Purpose
- When to use
- Inputs
- Required behavior
- Output expectations
- Style rules
- Editing constraints
- Facts to capture
- Verification checklist
- Failure / defer conditions

That’s probably enough structure without turning it into a giant schema language.

If you want, I can next show the exact prompt template `docmaint` would build from one of these `SKILL.md` files plus a `plan.json`.
