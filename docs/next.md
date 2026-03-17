# Next

## 1. ~~Remove output_mode~~

~~Remove `output_mode` from all skill frontmatter files and from the `SkillFrontmatter` type in `src/skills.ts`. It's parsed but never enforced — dead metadata that implies constraints that don't exist.~~

## 2. plan and status should work before first run

`docmaint plan` and `docmaint status` bail out with "No previous run found" when there's no state. This is the first thing a new user tries after `init`.

- `plan` with no state should show a full-pass preview: all skills would run, all files are in scope.
- `status` with no state should say "No previous run. Next run will be a full documentation pass." and show the current skill list.

`run` already handles this correctly (no state = full pass). `plan` and `status` should match.

## 3. --show-prompt on plan

Add `--show-prompt` flag to `docmaint plan`. For each skill that would run, print the fully assembled prompt: rendered template variables, included mixins, memory contents, and the docs-dir constraint wrapper.

This is the primary debugging tool when skills produce bad output. Users need to see exactly what the agent sees.

## 4. docmaint diff

New command that shows what the last run changed in the docs directory.

Simplest version: run `git diff` on the docs directory from the state's recorded commit to the current working tree. Falls back to showing all docs files if there's no baseline.

## 5. Better run output

Two changes:

### Progress format

Replace the current `Running skill: architecture-overview (1/5)` with a cleaner format:

```
[1/5] architecture-overview
```

Show elapsed time when a skill finishes:

```
[1/5] architecture-overview (42s)
```

Print total elapsed time and file count at the end:

```
Done in 3m 12s. 8 files written under dmdocs/
```

### Agent stream output

The current tool-call summaries (`-> Reading src/foo.ts`) are sparse and repetitive. Improve the stream handler to show more useful information:

- Collapse consecutive reads into a count: `-> Reading 12 files` instead of 12 separate lines
- Show writes prominently since those are the actual output: `-> Writing dmdocs/architecture.md`
- Show a brief summary line when the agent finishes (the final text output), trimmed to one or two lines

## 6. docmaint new-skill and new-mixin

Scaffolding commands.

`docmaint new-skill <name>` creates `.docmaint/skills/<name>/SKILL.md` with a documented template:

```markdown
---
name: <name>
description:
file_patterns: []
allowed_targets: []
# Optional fields:
# scope: repo           # repo or cross_repo
# memory: []            # memory file names to include in prompt
# includes: []          # mixin names to include
# after: []             # skills to run as post-passes
# after_only: false     # only run as a post-pass, never directly
# final: false          # run after all primary skills complete
# agent: claude         # override agent for this skill
# model:                # override model for this skill
# effort:               # override effort for this skill
---

# Purpose

What documentation does this skill produce? What questions should the result answer?

# What to produce

What files to write, suggested structure, length guidelines.

# How to write

Instructions for the agent: what to read, what to focus on, what to skip.

# Editing constraints

What files to write, what to preserve on updates.
```

`docmaint new-mixin <name>` does the same for `.docmaint/mixins/<name>/MIXIN.md`.

## 7. ~~status --exit-code~~

~~Add `--exit-code` flag to `docmaint status`. Return non-zero when documentation is stale (changed files exist and at least one skill would match). Enables CI integration:~~

```yaml
- run: docmaint status --exit-code
```

## 8. ~~Review skill at low effort~~

~~Add `effort: low` to the review skill's frontmatter. Review is a quick sanity check, not a deep analysis. It doesn't need the same effort level as primary skills.~~

## 9. Allow skills to target files outside docs_dir

Currently `allowed_targets` is relative to `docs_dir` and every prompt includes "All files must be written under ${docsDir}." This prevents skills from writing to project-root files like `README.md`.

Change: treat `allowed_targets` entries that start with `/` as absolute paths relative to the project root. Skills that declare absolute targets get a modified prompt constraint that lists the specific allowed paths instead of a blanket docs-dir restriction.

Example:

```yaml
allowed_targets:
  - "/README.md"           # project root
  - "dmdocs/overview.md"   # relative to docs_dir (current behavior)
```

This keeps the safety boundary for normal skills while allowing specific skills to write outside docs_dir.

## 10. Make review runnable standalone

The review skill is `after_only: true`, which means `docmaint run --skill review` doesn't work. It should. Running review standalone should review all existing docs in the docs directory, not just touched files.

When invoked directly (not as an after-pass), build the prompt with `{touched_files}` set to all `.md` files in the docs dir rather than bailing out.

## 11. Skill ordering

Skills currently run in filesystem (alphabetical) order. If `architecture-overview` should run before `subsystem-deep-dive` (so the architecture doc exists for deep-dives to reference), there's no way to express that.

Add an optional `priority` field to skill frontmatter (lower runs first, default 50). Or a simpler `depends_on` list. Either way, the ordering should be deterministic and visible via `docmaint plan`.

## 12. Run timing

Print wall-clock time per skill and total at the end of `docmaint run`. When deciding whether a skill is worth keeping or whether `review` justifies its cost, users need this data.

## 13. refresh-skills should show what changed

When built-in skills are updated upstream, `refresh-skills` currently just says "skipped existing." It should show which skills differ from the built-in version so users can decide whether to `--replace`.

```
architecture-overview: differs from built-in
review: up to date
shared-patterns: up to date
Use --replace to overwrite with built-in versions.
```

## 14. Configurable prompt wrapper

`renderPrompt` in `agent.ts` hardcodes the system-level instructions that wrap every skill body (`"Documentation lives under ${docsDir}. All files must be written under ${docsDir}."`). This should be user-configurable — e.g. a template file at `.docmaint/prompt.md` that users can edit to change how skills are framed to the agent. If the file doesn't exist, use the current hardcoded default.

## 15. ~~allowed_targets should use docs_dir, not hardcoded paths~~

~~Built-in skills hardcode `dmdocs/` in `allowed_targets` (e.g. `"dmdocs/architecture.md"`). If the user changes `docs_dir` in config, these don't update. Since `allowed_targets` isn't enforced at runtime this is cosmetic, but it's misleading and will become a real bug if we start enforcing targets.~~

~~Fix: make `allowed_targets` relative to `docs_dir` by convention (not including the docs_dir prefix). Rewrite the built-in skills to use relative paths like `"architecture.md"` or `"patterns/**"`. When enforcement is added later, resolve targets against the configured `docs_dir` at runtime.~~

## 16. --all should actually force a full re-examination

`docmaint run --all` passes empty `changedFiles` to every skill prompt. The `update-aware` mixin sees no changed files and may tell the agent to bail out ("these changes could not meaningfully affect the documentation"). The intent of `--all` is to re-examine everything, but the prompt contradicts that.

Fix: when `isFullPass` is true, either omit the changed-files section from the prompt entirely, or replace it with a note like "This is a full documentation pass. Examine the codebase broadly, not just changed files."

## 17. ~~Review skill should include coverage-discovery~~

~~The review skill reads `coverage` memory but doesn't include the `coverage-discovery` mixin. This means review can check coverage gaps but can't discover or record new ones. Since review reads broadly across docs and source, it's well-positioned to spot missing coverage entries.~~

~~Add `coverage-discovery` to review's `includes` list.~~
