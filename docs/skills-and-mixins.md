# Using Skills And Mixins

## What they are for

`docmaint` uses two repo-local building blocks to shape documentation work:

- **skills** define primary documentation workflows
- **mixins** add reusable secondary behavior to those workflows

The point is not just to have prompts in files. The point is to make documentation behavior visible, editable, and reusable inside the repo.

In practice:

- a skill says what kind of docs to write, where they can go, and when they are relevant
- a mixin says "while you do that, also do this extra thing"

Typical skills:

- write a repo overview
- maintain an architecture doc
- document shared patterns
- write subsystem deep dives
- document API surfaces or runbooks

Typical mixins:

- discover subsystems while doing architecture work
- collect glossary terms while writing docs
- keep a small memory file updated as the agent learns new repo structure

## Where they live

After `docmaint init`, the repo gets:

```text
.docmaint/
  skills/
    repo-summary/
      SKILL.md
    architecture-overview/
      SKILL.md
  mixins/
    subsystem-discovery/
      MIXIN.md
  memory/
    subsystems.yaml
```

These are normal repo files. You can read them, edit them, copy them, remove them, and commit them.

## How the workflow works

The usual loop is:

1. Run `docmaint init`.
2. Inspect the built-in skills and mixins with `docmaint ls`.
3. Open the `SKILL.md` and `MIXIN.md` files that matter for your repo.
4. Edit built-ins or add your own files.
5. Run `docmaint init` for a full generation pass, or `docmaint update` for incremental work.

`init` runs the selected skills as a full pass.

`update` is narrower. It looks at changed files and checks each skill's `file_patterns` to decide what should run. If you want to force something, you can explicitly select a skill with `--skill`.

## How skills work

A skill is the primary unit of documentation work.

Its frontmatter defines the operational boundaries:

- `allowed_targets`: which docs it may write
- `output_mode`: whether it creates, patches, or does either
- `file_patterns`: which source changes make it relevant on `update`
- `after`: which helper skills should run immediately after this skill
- `after_only`: marks a helper skill that is not part of the default skill list
- `final`: marks a skill that runs once after the rest of the run finishes
- `memory`: optional memory files to include in the prompt
- `includes`: optional mixins to append

Its body defines the instructions:

- what the doc is for
- what questions it should answer
- how to work
- how to structure the result
- what not to rewrite or disturb

Example:

```yaml
---
name: api-surface
description: Keep API reference docs current for public endpoints.
allowed_targets:
  - "docs/api/**"
output_mode: patch_or_create
file_patterns:
  - "src/routes/**"
  - "openapi/**"
  - "*.proto"
---
```

That skill could tell the agent to maintain docs for:

- public HTTP endpoints
- request and response shapes
- auth requirements
- compatibility notes

This is the main customization model in `docmaint`: if a repo has a recurring documentation surface, add a skill for it.

## How mixins work

A mixin is not a standalone documentation task. It is extra behavior that can be attached to one or more skills.

That makes mixins useful for things you want to reuse across multiple workflows without copying the same instructions into every skill.

Example:

```yaml
---
name: glossary-capture
description: Record important project terms encountered during documentation work.
memory:
  - glossary
---
```

A skill can opt into it with:

```yaml
includes:
  - glossary-capture
```

If several skills include that mixin, they can all contribute to `.docmaint/memory/glossary.yaml` while still focusing on their main outputs.

That is the intended role of mixins:

- share extra behavior
- avoid repeating the same instructions across skills
- layer memory-related side work onto primary doc workflows

## How prompt assembly works

When `docmaint` runs a skill, it assembles one prompt from several pieces.

In practice, the prompt can include:

1. a small fixed wrapper that says which docs directory the agent must write under
2. memory requested by the skill
3. memory requested by included mixins
4. the skill body, with documented variables resolved
5. the included mixin bodies as additional behavior, with the same variable resolution

Documented variables are the public prompt contract for skills:

- always available: `{docs_dir}`
- repo-scoped: `{repo_name}`, `{repo_path}`
- repo update: `{changed_files}`
- cross-repo init: `{repos_in_scope}`
- cross-repo update: `{changed_files_by_repo}`
- after-pass: `{previous_skill_name}`, `{previous_skill_description}`, `{previous_skill_prompt}`
- after-pass and final-pass: `{touched_files}`

`docmaint` formats list-shaped values into readable bullets before substitution. If a documented variable is unavailable for a given run, it renders as `n/a`. Unknown variables are left alone so mistakes are visible in the prompt.

So the mental model is:

- the skill is the main workflow
- mixins are extra behaviors that travel with that workflow
- memory is shared context that can persist across runs

## Examples

### Architecture plus subsystem discovery

The built-in `architecture-overview` skill writes the main architecture doc.

It includes the built-in `subsystem-discovery` mixin, which means the same run can also update `.docmaint/memory/subsystems.yaml` with newly encountered subsystems.

That gives you two useful outcomes from one pass:

- the architecture doc gets updated
- later skills have subsystem memory to build on

### Subsystem deep dives that stay targeted

The built-in `subsystem-deep-dive` skill reads subsystem memory and writes one doc per subsystem.

On `update`, it can combine:

- the current changed file list
- subsystem `file_patterns` stored in memory

to decide which subsystem docs need attention.

This is a good example of a skill doing more than "write one file." It can maintain a family of related docs while staying scoped to the areas that actually changed.

### A team-specific API docs skill

A backend team could add a custom `api-surface` skill that only runs when route files, OpenAPI specs, or protobuf definitions change.

That lets the team keep endpoint docs current without mixing that responsibility into overview or architecture docs.

### A reusable glossary mixin

A team could attach a `glossary-capture` mixin to `repo-summary`, `architecture-overview`, and `subsystem-deep-dive`.

Each run would keep improving the shared glossary memory file, and future doc runs could use that memory to stay consistent about project terminology.

## What to put in a skill vs a mixin

Put something in a skill when it defines a distinct documentation surface or output.

Put something in a mixin when it is secondary behavior that should travel with multiple skills.

A good rule of thumb:

- "write or maintain this kind of doc" -> skill
- "while doing that, also capture or update this extra context" -> mixin

## What users can do

The intended capabilities are deliberately simple:

- inspect built-in skills and mixins
- customize them for one repo
- add custom skills for repo-specific documentation needs
- add custom mixins for reusable side behavior
- keep lightweight memory files that help later runs stay targeted and consistent

This is what makes `docmaint` repo-owned rather than prompt-owned. The documentation workflow lives in versioned files that the project can evolve over time.
