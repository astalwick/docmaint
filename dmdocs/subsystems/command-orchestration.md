# Command Orchestration

See [../architecture.md](../architecture.md) for the full system map and [../patterns/code-shape.md](../patterns/code-shape.md) for the repo's preference for explicit command files.

## Purpose

This subsystem is the user-facing control layer for `docmaint`. It turns a CLI invocation into a concrete setup step, dry-run plan, status report, or documentation run by loading repo state, selecting repos and skills, and calling into the lower-level state, registry, git, and execution modules.

Its job is coordination, not policy. The command modules keep the control flow visible in one place and rely on smaller modules for config, git inspection, skill matching, prompt building, and pass execution.

## Key files

- [`../../src/cli.ts`](../../src/cli.ts) registers the command surface.
- [`../../src/commands/init.ts`](../../src/commands/init.ts) bootstraps `.docmaint/` without invoking an agent.
- [`../../src/commands/run.ts`](../../src/commands/run.ts) is the single execution command for full, explicit, and incremental runs.
- [`../../src/commands/plan.ts`](../../src/commands/plan.ts) previews what `run` would do, including matched files and skills.
- [`../../src/commands/status.ts`](../../src/commands/status.ts) reports the current baseline and which skills are ready now.
- [`../../src/commands/add-repo.ts`](../../src/commands/add-repo.ts) and [`../../src/commands/remove-repo.ts`](../../src/commands/remove-repo.ts) manage multi-repo config membership.
- [`../../src/commands/ls.ts`](../../src/commands/ls.ts) lists skills (with `[after-only]` and `[final]` tags) and mixins.
- [`../../src/commands/refresh-skills.ts`](../../src/commands/refresh-skills.ts) copies built-in skills and mixins into `.docmaint/`, with `--replace` to overwrite existing repo-local copies.

## Structure

`src/cli.ts` is intentionally thin. It creates the Commander program and hands registration to one file per command. That keeps each command readable as a self-contained script instead of routing through a shared dispatcher.

The command files are split by user intent rather than by backend concern:

- `init` is setup-only and leaves agent execution to `run`.
- `run` owns the actual execution lifecycle, whether that means first-run generation, `--all`, `--skill`, or normal incremental selection.
- `plan` and `status` reuse the same repo filtering and baseline logic for read-only inspection.
- `add-repo` and `remove-repo` keep config edits explicit instead of overloading `init` with reconfiguration behavior.
- `ls` and `refresh-skills` support the repo-local workflow model without inventing a separate admin layer. `refresh-skills` handles both skills and mixins in a single command.

That split matches how users think about the tool. A developer can usually open one command file and understand the entire lifecycle for that CLI entry point.

## Important flows

### Bootstrap flow

`registerInitCommand()` in [`../../src/commands/init.ts`](../../src/commands/init.ts):

- creates or reuses `.docmaint/config.yaml`
- copies built-in skills and mixins into `.docmaint/`
- creates `.docmaint/memory/`
- stops there and tells the user to run `docmaint run`

The important design choice is separating scaffolding from execution. `init` is idempotent and safe to re-run because it only creates missing local files and copies missing built-ins. All baseline capture and agent work now live in `run`.

### Execution flow

`registerRunCommand()` in [`../../src/commands/run.ts`](../../src/commands/run.ts):

- loads config and prior state
- resolves which repos are in scope from config and `--repo`
- starts from the previous per-repo state map so `--repo` runs do not discard baselines for repos outside the current filter
- decides between three modes:
  - full pass when `--all` is set or there is no state and no explicit baseline
  - explicit pass when `--skill` is given
  - incremental pass when a baseline comes from state or `--since`
- computes changed files per repo only when the run is incremental
- matches repo-scoped skills against those files unless `--skill` forces a manual selection
- chooses a per-repo docs target and, in multi-repo mode, keeps the process working directory at the config root so the agent can still see `.docmaint/` and sibling repos
- runs the selected skills and any follow-up `after` skills
- runs cross-repo skills against the aggregated change set
- writes a fresh state snapshot at the end, with per-repo commits and `skills_run` listing all skills (primary and final) whose main pass and any declared `after` passes completed successfully

Two command-level decisions matter here. First, `run` records each repo's current commit before skill execution starts, so the next baseline reflects what the command observed rather than any later repository edits. Second, cross-repo work is not a separate mode; it is a second phase of the same run that reuses the aggregated change set from the repo loop.

### Read-only inspection flow

`registerPlanCommand()` and `registerStatusCommand()` in [`../../src/commands/plan.ts`](../../src/commands/plan.ts) and [`../../src/commands/status.ts`](../../src/commands/status.ts) deliberately mirror `run` without invoking the agent.

`status` answers "what is my current baseline and which skills are ready?" `plan` answers "what would `run` do and why?" by showing changed files, matched patterns, and on-demand-only skills. That split keeps the fast path terse while preserving a deeper debugging view when needed.

### Config maintenance flow

`registerAddRepoCommand()` and `registerRemoveRepoCommand()` in [`../../src/commands/add-repo.ts`](../../src/commands/add-repo.ts) and [`../../src/commands/remove-repo.ts`](../../src/commands/remove-repo.ts) keep multi-repo setup changes out of `init`.

That matters because `init` is treated as scaffolding, not as a generic config editor. Repo membership changes are explicit command actions backed by [`addRepo()` in `src/config.ts`](../../src/config.ts) and [`removeRepo()` in `src/config.ts`](../../src/config.ts), which compare repos by resolved path instead of raw string equality.

## Dependencies and boundaries

This subsystem depends on:

- [`../../src/config.ts`](../../src/config.ts), [`../../src/state.ts`](../../src/state.ts), and [`../../src/memory.ts`](../../src/memory.ts) for file-backed repo state
- [`../../src/git.ts`](../../src/git.ts) for baseline resolution and changed-file inspection
- [`../../src/skills.ts`](../../src/skills.ts) for loading and matching workflow definitions
- [`../../src/agent.ts`](../../src/agent.ts) and [`../../src/pass.ts`](../../src/pass.ts) for prompt rendering and agent execution

Other parts of the runtime do not call back into the command layer. The direction is one-way: commands compose lower-level modules and expose the tool's public behavior.

The practical boundary is simple: if a change affects CLI flags, repo iteration, baseline handling, or the order in which skills run, it belongs here. If it affects file formats, prompt content, or skill definitions themselves, it belongs in the adjacent subsystems instead.
