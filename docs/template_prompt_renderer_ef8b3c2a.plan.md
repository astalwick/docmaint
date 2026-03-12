---
name: Template Prompt Renderer
overview: Assume multi-pass skill execution has landed. Replace the family of hardcoded prompt builders with one prompt renderer that resolves template variables inside SKILL.md bodies. Keep prompts repo-owned, keep the runtime focused on orchestration, and do not introduce wrapper prompt files as a new artifact type.
todos:
  - id: phase1-contract
    content: Define the variable contract and add a single renderPrompt entry point
    status: pending
  - id: phase2-context
    content: Replace buildPrompt/buildUpdatePrompt/buildCrossRepoPrompt/buildPostPassPrompt with small context builders
    status: pending
  - id: phase3-builtins
    content: Update built-in skills to use template variables directly in SKILL.md
    status: pending
  - id: phase4-cleanup
    content: Remove obsolete prompt-builder code and update docs/tests
    status: pending
isProject: false
---

# Template Prompt Renderer

## Goal

Move prompt structure out of application code and into skills.

After the multi-pass plan lands, `docmaint` will already have more execution modes:

- full repo pass
- update pass
- cross-repo pass
- after-skill post-pass

Adding a new hardcoded prompt builder for each mode is the wrong direction. The follow-on move is to keep one renderer in app code and make skills responsible for how they use the context they are given.

## Why this shape

This is the same architectural move as skills and mixins:

- app code provides orchestration and data
- repo files provide behavior

That keeps `docmaint` flexible without inventing another prompt artifact.

This plan explicitly does **not** add wrapper `.md` files for prompt shells. That would make prompt behavior harder to read by splitting one skill across multiple files and adding a new user-facing concept that is prompt plumbing, not domain behavior.

---

## Phase 1: Define the prompt variable contract

Before changing rendering, make the variable surface explicit. This becomes part of the skill API.

Files likely involved:

- [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts)
- [docs/spec.md](/Users/arlen/dev/docmaint/docs/spec.md)
- [docs/skills-and-mixins.md](/Users/arlen/dev/docmaint/docs/skills-and-mixins.md)

### What to build

Add one renderer entry point in `src/agent.ts`:

```ts
type PromptVariables = Record<string, string>;

renderPrompt(root: string, skill: Skill, variables: PromptVariables): string
```

Responsibilities:

- load skill memory and included mixin memory exactly like today
- load the skill body plus included mixin bodies exactly like today
- resolve `{variable_name}` placeholders with simple string replacement
- replace documented variables when values are available
- render documented-but-unavailable variables as `n/a`
- leave unknown variables unchanged so broken skills are obvious

Define an initial variable contract. Keep it small and concrete:

- always available:
  - `{docs_dir}`
- repo-scoped:
  - `{repo_name}`
  - `{repo_path}`
- repo update:
  - `{changed_files}`
- cross-repo init:
  - `{repos_in_scope}`
- cross-repo update:
  - `{changed_files_by_repo}`
- after-pass:
  - `{previous_skill_name}`
  - `{previous_skill_description}`
  - `{previous_skill_prompt}`
  - `{touched_files}`

Rules:

- values are preformatted strings, not structured objects
- `{docs_dir}` is always the repo-relative docs output path, never an absolute filesystem path
- list variables like `changed_files`, `repos_in_scope`, and `touched_files` are rendered by app code into readable bullet lists before substitution
- `{changed_files_by_repo}` is rendered by app code as grouped bullets by repo
- variable substitution applies only to the skill body and included mixin bodies, not to memory file contents
- `{repos_in_scope}` is a repo list; `{changed_files_by_repo}` is the grouped repo-plus-files block for cross-repo update and should not be collapsed into one flat variable

### Why this phase first

Once variables are in skills, they are public surface. The important decision is not the string replacement code. It is choosing and documenting the contract carefully.

### Tests

- renderer substitutes known variables
- renderer leaves unknown variables intact
- documented-but-unavailable variables render as `n/a`
- memory and mixin inclusion still work when the skill body contains variables
- variable resolution happens for mixin bodies too, not only the main skill body
- cross-repo update preserves grouped repo/file context via `{changed_files_by_repo}`

---

## Phase 2: Replace prompt builders with context builders

Once `renderPrompt()` exists, the mode-specific logic should become data assembly, not prompt assembly.

Files likely involved:

- [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts)
- [src/pass.ts](/Users/arlen/dev/docmaint/src/pass.ts)
- [src/commands/init.ts](/Users/arlen/dev/docmaint/src/commands/init.ts)
- [src/commands/update.ts](/Users/arlen/dev/docmaint/src/commands/update.ts)

### What to build

Keep the current builder surface:

- `buildPrompt`
- `buildUpdatePrompt`
- `buildCrossRepoPrompt`
- `buildCrossRepoUpdatePrompt`
- `buildPostPassPrompt`

Make each builder a thin wrapper around `renderPrompt()`. Each wrapper does only this:

- gather the correct values for that mode
- format the list-shaped values once
- call `renderPrompt()`

The important distinction is:

- builders assemble mode-specific data
- renderer assembles the final prompt
- skills own wording

### Runtime invariants

Keep only orchestration-level constraints in app code. If there is a universal invariant like “all files must be written under `{docs_dir}`”, it may remain as a small fixed wrapper added by `renderPrompt()`.

Do not keep mode-specific English prose in app code after this phase.

### Tests

- repo pass renders `{repo_name}`, `{repo_path}`, and `{docs_dir}` as expected
- update pass includes formatted `{changed_files}`
- cross-repo pass includes formatted `{repos_in_scope}`
- cross-repo update includes grouped `{changed_files_by_repo}`
- after pass includes previous skill context and `{touched_files}`
- commands still invoke the agent with the same effective context, just rendered through the new path

---

## Phase 3: Rewrite built-in skills to own their prompts

After the renderer exists, built-in skills need to stop relying on hardcoded prompt text in app code.

Files likely involved:

- built-in `skills/*/SKILL.md`
- possibly built-in mixins that want prompt variables

### What to change

Rewrite built-in skills so the body includes the context it needs directly.

Examples:

- repo-oriented skills can reference `{repo_name}`, `{repo_path}`, and `{docs_dir}`
- update-oriented guidance can reference `{changed_files}`
- after-skills like `review` can reference `{previous_skill_name}`, `{previous_skill_prompt}`, and `{touched_files}`
- cross-repo init skills can reference `{repos_in_scope}`
- cross-repo update skills can reference `{changed_files_by_repo}`

The result should be that reading a `SKILL.md` tells you what the agent will see, without needing to inspect a mode-specific prompt builder in code.

### Constraints

- do not introduce a second file type for prompt wrappers
- do not over-template skills just because variables exist
- keep built-in skills readable as plain instructions, not as variable soup

### Tests

- smoke tests for representative built-ins:
  - a normal repo skill
  - an update-relevant skill using `{changed_files}`
  - an after-skill using previous-pass context
  - a cross-repo init skill using `{repos_in_scope}`
  - a cross-repo update skill using `{changed_files_by_repo}`

---

## Phase 4: Cleanup and documentation

Finish the move by removing the old assumptions from code and docs.

Files likely involved:

- [src/agent.test.ts](/Users/arlen/dev/docmaint/src/agent.test.ts)
- [src/skills.test.ts](/Users/arlen/dev/docmaint/src/skills.test.ts)
- [docs/spec.md](/Users/arlen/dev/docmaint/docs/spec.md)
- [docs/skills-and-mixins.md](/Users/arlen/dev/docmaint/docs/skills-and-mixins.md)

### What to document

Add a clear section describing:

- the prompt variable contract
- which variables are always available vs mode-specific
- that documented-but-unavailable variables render as `n/a`
- that unknown variables remain literal
- that prompt structure now lives mainly in skills
- that substitution applies to skill and mixin bodies, not memory contents

Update examples so they show skills using variables directly.

### Code cleanup

- remove dead prompt-builder helpers
- keep `src/agent.ts` flat; if it gets too long, split only by domain, not by abstraction layer
- keep list formatting helpers small and local unless they are used at least three times

---

## Explicitly deferred

- wrapper `.md` files for prompt shells
- conditionals, loops, or a real template engine
- variable transforms like `join`, `indent`, or filters
- validation that every skill references only documented variables
- migration tooling that rewrites user skills automatically

---

## Success criteria

The end state should feel simpler, not more flexible-but-vaguer.

Good signs:

- adding a new execution mode mostly means adding a variable builder, not a new prompt authoring function
- built-in skills read like the real prompt, not half a prompt
- `docmaint` remains centered on skills and mixins, without adding another user-facing prompt artifact
