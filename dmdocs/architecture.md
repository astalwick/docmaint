# Architecture

See [overview.md](overview.md) for the quick project summary and [README.md](README.md) for the reading order across the rest of the docs.

## System overview

`docmaint` is a local TypeScript CLI for maintaining Markdown documentation in a repository with help from an installed agent CLI. The runtime is deliberately file-first: configuration lives in `.docmaint/config.yaml`, run state lives in `.docmaint/state.yaml`, reusable prompt context lives in `.docmaint/memory/*.yaml`, and the documentation workflows themselves are Markdown files copied into `.docmaint/skills` and `.docmaint/mixins`.

The current command surface separates setup from execution. `init` creates the local scaffolding and seeds the repo-local workflow registry. `run` handles both first-run generation and incremental updates. `plan` and `status` reuse the same repo-selection and skill-selection data without invoking an agent. Multi-repo support is folded into those same flows by storing `repos` as an array in config and looping over it at the command layer.

The architecture stays small by keeping each concern in one narrow module family: commands orchestrate, file-backed modules expose state, registry modules describe available work, and the execution layer turns a selected skill into an agent run. The deeper subsystem pages follow the same breakdown:

- [subsystems/command-orchestration.md](subsystems/command-orchestration.md)
- [subsystems/repo-state-and-change-tracking.md](subsystems/repo-state-and-change-tracking.md)
- [subsystems/skill-and-mixin-registry.md](subsystems/skill-and-mixin-registry.md)
- [subsystems/prompt-and-agent-execution.md](subsystems/prompt-and-agent-execution.md)

## Major components

### Command orchestration

[`src/cli.ts`](../src/cli.ts) registers one file per command under [`src/commands/`](../src/commands). Those command files are the visible control layer of the tool:

- `init` in [`src/commands/init.ts`](../src/commands/init.ts) creates config, copies built-in skills and mixins into `.docmaint/`, creates `.docmaint/memory/`, and stops there.
- `run` in [`src/commands/run.ts`](../src/commands/run.ts) is the main execution path. It decides between full, explicit, and incremental runs, loops over repos, runs matching skills, runs any `after` passes, and writes the new state snapshot.
- `plan` in [`src/commands/plan.ts`](../src/commands/plan.ts) mirrors `run`'s selection logic without invoking an agent.
- `status` in [`src/commands/status.ts`](../src/commands/status.ts) reports the last recorded baseline, how far each repo has moved since then, and which skills are currently ready.
- [`src/commands/add-repo.ts`](../src/commands/add-repo.ts), [`src/commands/remove-repo.ts`](../src/commands/remove-repo.ts), [`src/commands/refresh-skills.ts`](../src/commands/refresh-skills.ts), and [`src/commands/ls.ts`](../src/commands/ls.ts) support config maintenance and workflow inspection.

The design choice here is explicit orchestration over a generic runner. Each command keeps its own control flow readable in one file and composes lower-level modules directly.

### Repo state and change tracking

[`src/config.ts`](../src/config.ts), [`src/state.ts`](../src/state.ts), [`src/memory.ts`](../src/memory.ts), and [`src/git.ts`](../src/git.ts) own the durable inputs that make `docmaint` incremental.

- [`src/config.ts`](../src/config.ts) loads and writes `.docmaint/config.yaml`, including the configured agent, docs directory, and repo list.
- [`src/state.ts`](../src/state.ts) loads and writes `.docmaint/state.yaml`, which stores the last run timestamp, one commit per repo, and the list of skills that succeeded.
- [`src/memory.ts`](../src/memory.ts) exposes `.docmaint/memory/*.yaml` as raw text for prompt construction.
- [`src/git.ts`](../src/git.ts) wraps `git` calls for `HEAD`, baseline validation, changed-file lists, and ahead counts.

These modules are thin by design. They mostly mirror on-disk shapes directly instead of building a richer internal model.

### Skill and mixin registry

The workflow registry is split between built-in defaults and repo-local runtime copies:

- built-in skills under [`skills/`](../skills)
- built-in mixins under [`mixins/`](../mixins)
- repo-local copies under `.docmaint/skills` and `.docmaint/mixins`
- loaders and matchers in [`src/skills.ts`](../src/skills.ts) and [`src/mixins.ts`](../src/mixins.ts)

Skills are the main unit of documentation work. Their frontmatter mixes two kinds of metadata:

- selection metadata such as `scope` and `file_patterns`
- execution and prompt metadata such as `includes`, `memory`, `after`, `after_only`, `final`, `agent`, `model`, and `effort`

That split is important to the architecture. Commands care about whether a skill should run, while the execution layer cares about what context the skill expands into. The registry layer itself does not know about git baselines or child processes.

Two flags affect when a skill participates in the run:

- `after_only` removes a skill from primary selection so it only runs as a post-pass triggered by another skill's `after` list.
- `final` defers a skill to the end of its scope (repo or cross-repo). Final skills see the list of all Markdown files touched by earlier skills in the same scope, rather than just the output of one primary skill.

### Prompt and agent execution

[`src/agent.ts`](../src/agent.ts) and [`src/pass.ts`](../src/pass.ts) turn a selected skill into an observed run.

- [`src/agent.ts`](../src/agent.ts) renders the final prompt, prepends the docs-directory write constraint, expands included mixins and memory files, fills documented template variables, and detects the backend from the configured executable name. It provides prompt builders for each execution context: single-repo (`buildUpdatePrompt`), cross-repo (`buildCrossRepoUpdatePrompt`), and final-pass variants (`buildFinalRepoPrompt`, `buildFinalCrossRepoPrompt`) that inject `{touched_files}` instead of `{changed_files}`. The invocation layer spawns `claude` or `codex` as a child process and parses their JSON streaming output.
- [`src/pass.ts`](../src/pass.ts) snapshots the docs directory before and after the run, computes which Markdown files changed, and uses that touched-file list to run any `after` skills as post-passes. The snapshot-diff cycle (`snapshotDocsDir` → `invokeAgent` → `diffSnapshots`) is the core mechanism for detecting what a skill produced.

This keeps prompt shaping separate from run lifecycle. Commands decide that a skill should run; the execution layer decides what the agent sees and how doc changes are detected.

## Component interactions

The dependency direction is mostly one-way:

1. A command loads config, repo-local skills, and any prior state it needs.
2. The command filters repos by `--repo`, then derives a docs target for each repo from `docs_dir` and the repo name.
3. For incremental planning or execution, the command asks [`src/git.ts`](../src/git.ts) to resolve the baseline commit from `.docmaint/state.yaml` or `--since`, then collect changed files.
4. The command uses `matchSkills()` or `explainSkillMatches()` in [`src/skills.ts`](../src/skills.ts) to decide which skills are relevant. `--skill` bypasses changed-file matching and treats the named skills as unconditional.
5. For each selected primary skill, the command asks [`src/agent.ts`](../src/agent.ts) to render a prompt with repo metadata, changed files, included mixins, and memory text.
6. [`src/pass.ts`](../src/pass.ts) invokes the external agent, compares docs-directory snapshots, and returns the touched Markdown files.
7. If the skill declares `after` passes and the primary pass touched Markdown, `runAfterPasses()` in [`src/pass.ts`](../src/pass.ts) reuses the same execution path with post-pass context.
8. After all primary and after passes for a scope complete, any `final` skills run. `run` takes a pre-run snapshot of the docs directory for each scope, diffs it against the post-run state, and passes the aggregated touched-file list to `buildFinalRepoPrompt` or `buildFinalCrossRepoPrompt`. Final skills can themselves declare `after` passes, which follow the same post-pass flow.
9. At the end of `run`, [`src/state.ts`](../src/state.ts) writes the new timestamp, per-repo commit map, and the list of primary skills whose full pass completed successfully.

The important boundaries are simple:

- registry modules describe what workflows exist, but they do not know about repo history or child processes
- file-backed modules expose config, state, memory, and git facts, but they do not know anything about skill selection
- the execution layer knows how to talk to the external agent, but it does not decide which skills are in scope

## Data flow

### Setup flow

`docmaint init` in [`src/commands/init.ts`](../src/commands/init.ts):

1. creates `.docmaint/config.yaml` if it does not already exist
2. copies built-in skills and mixins into `.docmaint/` without overwriting repo-local edits
3. creates `.docmaint/memory/`
4. stops there and tells the user to run `docmaint run`

That is the key boundary between setup and execution in the current CLI.

### Run flow

`docmaint run` in [`src/commands/run.ts`](../src/commands/run.ts) has one execution engine with three entry modes:

- full pass: first run with no state, or `--all`
- explicit pass: `--skill`, which bypasses changed-file matching and does not require prior state
- incremental pass: normal changed-file matching against the stored baseline or `--since`

The execution order within a single `run` invocation has four phases:

1. **Per-repo primary skills** — for each repo in scope, `run` captures the current `HEAD`, selects matching repo-scoped skills (excluding `after_only` and `final` skills), builds prompts, runs the agent, and triggers any `after` passes. In multi-repo mode, repo-scoped output goes under a repo-named subdirectory of the configured docs directory.
2. **Cross-repo primary skills** — skills with `scope: cross_repo` run against the aggregated change set across all repos and write into the shared docs root. Each gets its own `after` passes.
3. **Per-repo final skills** — `run` compares a pre-run docs snapshot with the current state to find all Markdown files touched by primary skills in that repo's docs directory. If any files changed (or `--skill` was used), each final skill runs with a `{touched_files}` variable listing those files. Final skills can themselves declare `after` passes.
4. **Cross-repo final skills** — same as above, but scoped to the entire docs directory and run once across all repos.

One subtle but important behavior is that state is written at the end even if some skills fail. The commit snapshot is therefore "what this run observed per repo," while `skills_run` is the narrower record of which primary skills actually completed successfully.

### Planning and status flow

`docmaint plan` and `docmaint status` reuse the same underlying facts but stop short of writing docs:

- [`src/commands/plan.ts`](../src/commands/plan.ts) explains what `run` would do, including changed files, matched patterns, and on-demand-only skills
- [`src/commands/status.ts`](../src/commands/status.ts) reports the last recorded run, current `HEAD`, commit distance from baseline, and which skills are ready right now

This is a recurring design choice in the repo: selection logic is shared, while execution stays isolated in `run`.

## Key decisions

- File-first runtime state. Config, state, memory, skills, and mixins are normal files in or beside the repo, which keeps the system inspectable and editable.
- Repo-local workflow copies. Built-in skills and mixins are only seeds. Once copied into `.docmaint/`, the repo-local versions become the runtime source of truth.
- One execution command. `run` replaces the older split between first-run generation and incremental update paths, which keeps baseline handling and post-pass behavior in one place.
- Simple file-pattern matching. Skill selection is based on `picomatch` against changed file paths, not AST or dependency-graph analysis, so the matching rules stay visible in `SKILL.md`.
- Prompt-side flexibility over runtime schema. Memory files stay raw YAML text, and several skill fields are treated as prompt instructions rather than runtime-enforced policy.
- Multi-repo as config, not a separate mode. The system uses the same orchestration loop for single-repo and multi-repo setups, with scope differences handled by skill metadata and docs-path derivation.

## External dependencies

- `git` for commit resolution, changed-file detection, and ahead counts through [`src/git.ts`](../src/git.ts)
- an installed `claude` or `codex` CLI for documentation generation through [`src/agent.ts`](../src/agent.ts)
- [`commander`](../package.json) for the CLI surface
- [`js-yaml`](../package.json) for config, state, skill frontmatter, mixin frontmatter, and memory files
- [`picomatch`](../package.json) for changed-file to skill matching
- [`stream-json`](../package.json) for parsing the streaming JSON output from supported agent backends

There is no database, network service, or background worker in the architecture. The only external processes the runtime depends on are `git` and the selected agent CLI.
