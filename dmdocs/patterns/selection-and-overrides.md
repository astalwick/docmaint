# Selection And Overrides

See [../architecture.md](../architecture.md) for the full command flow. This doc focuses on the recurring selection rules shared by `run`, `plan`, and `status`.

## Commands keep selection logic inline

`registerRunCommand()` in [src/commands/run.ts](../../src/commands/run.ts), `registerPlanCommand()` in [src/commands/plan.ts](../../src/commands/plan.ts), and `registerStatusCommand()` in [src/commands/status.ts](../../src/commands/status.ts) each do the same work in the command file instead of hiding it behind a shared selector:

1. load config and, when needed, state
2. load all local skills from `.docmaint/skills`
3. validate `--skill` names against those loaded skills
4. filter repos from config using `--repo`
5. split skills into repo-scoped and cross-repo sets
6. decide which repo-scoped skills apply
7. optionally aggregate changed files for a cross-repo view

This duplication is part of the codebase style. The user-visible command behavior stays readable without tracing a shared policy layer.

## Repo filters compare resolved paths, but config keeps the original strings

Repo config stays human-editable. `Config` in [src/config.ts](../../src/config.ts) stores paths like `"."` or `"apps/gateway"`, and `State` in [src/state.ts](../../src/state.ts) keys commit data by that same configured string.

The command layer normalizes only for comparisons:

- `registerRunCommand()`, `registerPlanCommand()`, and `registerStatusCommand()` resolve both `opts.repo` and `repo.path` with `path.resolve()` before filtering.
- `addRepo()` and `removeRepo()` in [src/config.ts](../../src/config.ts) resolve both sides before checking for duplicates or matches.

That pattern keeps the file format simple without making path comparisons fragile.

## Selection modes are similar, not identical

The three commands share repo filtering and changed-file matching, but they are not exact mirrors.

- `registerRunCommand()` has three modes: full pass on first run or `--all`, explicit pass with `--skill`, and incremental matching from `--since` or `.docmaint/state.yaml`.
- `registerPlanCommand()` has two modes: explicit `--skill`, or incremental matching from `--since` or `.docmaint/state.yaml`. There is no `--all` mode.
- `registerStatusCommand()` is state-only. It always reads the stored baseline from `.docmaint/state.yaml` and never accepts `--since`.

The overlap is still intentional: the commands share the same repo loop and matching helpers. But the differences matter when reading or extending them, especially around full-pass behavior and which baseline sources are allowed.

## Skill metadata is used as selection policy, not just prompt metadata

Several frontmatter fields in `SkillFrontmatter` from [src/skills.ts](../../src/skills.ts) change command behavior directly.

- `scope: "repo" | "cross_repo"` splits skills into per-repo work and aggregated multi-repo work.
- `file_patterns` makes a skill eligible for incremental matching through `matchSkills()` and `explainSkillMatches()`.
- missing `file_patterns` makes the skill effectively on-demand during incremental planning. `registerPlanCommand()` prints these as "On-demand only skills".
- `after_only` keeps a skill out of the default `run` selection. `registerRunCommand()` includes those skills only when explicitly named, and `registerLsCommand()` in [src/commands/ls.ts](../../src/commands/ls.ts) labels them as `[after-only]`. `registerPlanCommand()` does not apply that filter in its normal incremental view, so its output is slightly broader than what `run` would execute by default.
- `final` defers a skill to run after all other skills in its scope have completed. All three commands (`run`, `plan`, `status`) split skills into primary and final sets. `registerLsCommand()` labels these as `[final]`.
- `after` defines post-pass follow-up work through `runAfterPasses()` in [src/pass.ts](../../src/pass.ts).

The registry layer is lightweight, but the metadata is still treated as real command policy.

## Single-repo and multi-repo runs share one loop

The repo does not have a separate multi-repo execution engine. `registerRunCommand()`, `registerPlanCommand()`, and `registerStatusCommand()` all iterate over `config.repos` and branch only where scope actually matters.

Two recurring rules make that work:

- When the only repo in scope is `"."`, cross-repo skills are skipped entirely.
- In multi-repo mode, repo-scoped docs use `path.join(docsDir, repoName)`, while cross-repo work uses the shared `docsDir` root.

That first rule is deliberately narrow. A config with one non-root repo path still goes through the multi-repo-style branching. Together, these rules keep the root-repo case simple while letting the same code scale to named repo lists.

## Skills execute in a primary-then-final order

All primary skills run before any final skills. The execution order in `registerRunCommand()` is:

1. primary repo-scoped skills (per repo)
2. primary cross-repo skills
3. final repo-scoped skills (per repo)
4. final cross-repo skills

Final skills only run when there is actual work to do — `registerRunCommand()` gates them on whether a full pass, explicit skill selection, or incremental matches triggered earlier. `registerPlanCommand()` and `registerStatusCommand()` follow the same four-way split for display purposes.

This ordering is implemented by filtering skills into four groups early in each command:

- `primaryRepoSkills` / `finalRepoSkills`
- `primaryCrossRepoSkills` / `finalCrossRepoSkills`

That split is duplicated across `run`, `plan`, and `status`, consistent with the codebase's preference for readable repetition over a shared execution engine.

## Overrides follow a small, repeated precedence order

The command layer resolves overrides close to the point of use.

- Docs directory: `opts.docsDir ?? config.docs_dir` in [src/commands/run.ts](../../src/commands/run.ts) and [src/commands/plan.ts](../../src/commands/plan.ts)
- Baseline commit: `opts.since ?? state?.last_run.repos[repo.path]?.commit` in [src/commands/run.ts](../../src/commands/run.ts) and [src/commands/plan.ts](../../src/commands/plan.ts)
- Agent executable: `opts.agent ?? skill.frontmatter.agent ?? config.agent` in [src/commands/run.ts](../../src/commands/run.ts)
- Model and effort: CLI flag first, then skill frontmatter, with no config-level fallback in [src/commands/run.ts](../../src/commands/run.ts)
- Repo display name: `repo.name ?? path.basename(repoPath)` in [src/commands/run.ts](../../src/commands/run.ts) and `createMultiRepoConfig()` / `addRepo()` in [src/config.ts](../../src/config.ts)

There is no general override framework. Each command spells the precedence out where the value matters.

## State records what the command observed, not just clean success

`registerRunCommand()` in [src/commands/run.ts](../../src/commands/run.ts) writes state at the end even when some skills fail. The state file therefore carries two different kinds of facts:

- `last_run.repos` records the commit the command observed for each repo in scope, while preserving previously recorded commits for repos excluded by `--repo`
- `last_run.skills_run` records the primary skill names whose whole pass succeeded, which means any declared post-passes also had to succeed

That split shows up in [src/commands/run.test.ts](../../src/commands/run.test.ts): one test checks that filtered-out repos keep their prior commit, and another checks that a failed post-pass leaves `skills_run` empty.

## Honest note on inconsistency

The selection rules are consistent overall, but not every command presents them with the same level of detail. `plan` uses `explainSkillMatches()` to show matched files, patterns, and targets, while `status` uses `matchSkills()` and only reports a summary. The shared convention is the selection decision itself, not identical output formatting.
