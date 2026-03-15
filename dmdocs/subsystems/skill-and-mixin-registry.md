# Skill And Mixin Registry

See [../architecture.md](../architecture.md) for the top-level component breakdown and [../patterns/data-and-files.md](../patterns/data-and-files.md) for the file-format conventions behind skills, mixins, and memory.

## Purpose

This subsystem defines what documentation work exists in a repo and how that work is selected. Skills describe a documentation task, when it applies, what memory it needs, and which follow-up passes should run. Mixins are smaller instruction fragments that skills can include to share behavior without inventing a more complex plugin system.

The design goal is repo-local control. Built-in workflows ship with the package, but `docmaint` copies them into `.docmaint/skills` and `.docmaint/mixins` so a repository can change the documentation behavior without forking the runtime.

## Key files

- [`../../src/skills.ts`](../../src/skills.ts) loads, lists, matches, and copies skills.
- [`../../src/mixins.ts`](../../src/mixins.ts) does the same for mixins.
- [`../../skills/architecture-overview/SKILL.md`](../../skills/architecture-overview/SKILL.md) shows a normal repo-scoped skill with includes and an `after` pass.
- [`../../skills/subsystem-deep-dive/SKILL.md`](../../skills/subsystem-deep-dive/SKILL.md) shows a skill that reads memory and writes multiple docs under a bounded target area.
- [`../../skills/review/SKILL.md`](../../skills/review/SKILL.md) shows an `after_only` skill used as a post-pass.
- [`../../mixins/subsystem-discovery/MIXIN.md`](../../mixins/subsystem-discovery/MIXIN.md) and [`../../mixins/docs-awareness/MIXIN.md`](../../mixins/docs-awareness/MIXIN.md) show the intended role of mixins: reusable instructions that travel with multiple skills.

## Structure

The registry is intentionally lightweight:

- a skill is a directory with one `SKILL.md`
- a mixin is a directory with one `MIXIN.md`
- frontmatter carries the structured metadata
- the markdown body stays as plain prompt text

`loadSkill()` in [`../../src/skills.ts`](../../src/skills.ts) and `loadMixin()` in [`../../src/mixins.ts`](../../src/mixins.ts) only parse frontmatter and body. They do not try to normalize the prompt into a richer internal model. That keeps the runtime small and makes the repo-local copies easy for humans to edit directly.

The key frontmatter fields divide responsibility cleanly:

- `name` and `description` are the only hard-required identity fields.
- `file_patterns` and `scope` are selection metadata used by commands. `scope` defaults to `repo` when omitted.
- `includes` and `memory` are prompt-expansion metadata used by the agent layer.
- `after`, `after_only`, and `final` are pass orchestration metadata shared between the command and pass layers. `final` defers a skill to the end of its scope so it can see all Markdown files touched by earlier skills rather than just one primary skill's output.
- `allowed_targets` and `output_mode` are documentation instructions for the agent, not hard runtime enforcement.

That split is why the same `Skill` object can flow through multiple subsystems without a separate translation step.

## Important flows

### Loading and listing workflows

`listSkills()` and `listMixins()` support `docmaint ls` by returning a small user-facing summary. `loadAllSkills()` supports the command paths that need to select and run skills, while mixins are usually loaded later and by name through `loadMixin()` when prompt construction expands a skill's `includes`.

The important design choice is that these execution paths read from `.docmaint/`, not from the built-in package directories. The project-local copy is the source of truth once `init` has run.

### Matching skills to changes

`matchSkills()` and `explainSkillMatches()` in [`../../src/skills.ts`](../../src/skills.ts) use `picomatch` against the changed-file list from git.

This keeps skill selection deliberately simple:

- the runtime does not inspect ASTs or module graphs
- skills with no `file_patterns` are treated as on-demand only and only run through `--skill`
- commands can choose either a boolean match view or a richer explanation view

That makes `run`, `status`, and `plan` consistent with each other while keeping the matching rules easy to reason about from the `SKILL.md` frontmatter alone. The registry layer does not hide `after_only` or `final` skills or apply any other policy beyond matching; callers decide whether those skills belong in a given command path.

### Copying built-ins into repo-local storage

`copyBuiltinSkills()` and `copyBuiltinMixins()` in [`../../src/skills.ts`](../../src/skills.ts) and [`../../src/mixins.ts`](../../src/mixins.ts) backfill missing built-in definitions without overwriting existing repo-local directories.

That non-destructive copy behavior is the core boundary of this subsystem. Built-ins act as defaults and upgrade seeds; `.docmaint/skills` and `.docmaint/mixins` act as the editable runtime registry. [`refresh-skills`](../../src/commands/refresh-skills.ts) handles both skills and mixins: it adds missing built-ins non-destructively by default and, with `--replace`, overwrites existing repo-local copies with the packaged versions.

## Dependencies and boundaries

This subsystem has no runtime imports from other project modules. `skills.ts` and `mixins.ts` only use `fs`, `path`, `js-yaml`, and `picomatch`.

The rest of the codebase depends on this registry:

- [`../../src/agent.ts`](../../src/agent.ts) reads `includes` and `memory` when building prompts
- [`../../src/pass.ts`](../../src/pass.ts) and the command layer interpret `after`, `after_only`, and `final`
- commands use `loadAllSkills()`, `matchSkills()`, `copyBuiltinSkills()`, and the corresponding mixin functions

This subsystem does not know about git baselines, docs snapshots, or child processes. Its job stops at "what workflows exist and what metadata do they declare?"

If a change affects how workflows are expressed, copied, or matched, it belongs here. If it affects when commands call those workflows or how prompts are executed, it belongs in the adjacent orchestration or execution subsystems.
