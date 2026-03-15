# Repo State And Change Tracking

See [../architecture.md](../architecture.md) for the full lifecycle and [../patterns/data-and-files.md](../patterns/data-and-files.md) for the repo-wide conventions around `.docmaint/` files.

## Purpose

This subsystem owns the durable inputs that let `docmaint` behave incrementally instead of regenerating everything on every run. It stores configuration, records the per-repo commit snapshots that later runs diff against, exposes prompt memory files, and provides the git queries that turn "recorded commit" into "what changed since then?"

Its role is deliberately narrow: keep the runtime's file-backed state inspectable and make changed-file computation a separate boundary from command logic.

## Key files

- [`../../src/config.ts`](../../src/config.ts) loads and writes `.docmaint/config.yaml`.
- [`../../src/state.ts`](../../src/state.ts) loads and writes `.docmaint/state.yaml`.
- [`../../src/memory.ts`](../../src/memory.ts) exposes `.docmaint/memory/*.yaml` as prompt inputs.
- [`../../src/git.ts`](../../src/git.ts) resolves commits and lists changed files through `git`.
- [`../../.docmaint/config.yaml`](../../.docmaint/config.yaml) is the live config for this repo.
- [`../../.docmaint/memory/subsystems.yaml`](../../.docmaint/memory/subsystems.yaml) is a concrete example of prompt memory shared across documentation runs.

## Structure

The subsystem is split by file ownership:

- config answers "how should `docmaint` run?"
- state answers "what run snapshot was recorded last time?"
- memory answers "what durable repo facts should prompts reuse?"
- git answers "what changed between two commits?"

That separation is more important than it first appears. The command layer can compose these concerns without any one module needing to understand the full update lifecycle.

The modules are also intentionally thin. They mostly mirror on-disk shapes directly:

- `Config` in [`../../src/config.ts`](../../src/config.ts) matches `agent`, `docs_dir`, and `repos`
- each repo entry in `Config` is just a stored `path` string plus an optional display `name`
- `State` in [`../../src/state.ts`](../../src/state.ts) is just `last_run`
- memory files are not parsed into typed domain objects at all

This is a file-first boundary, not a model layer. The config module does not normalize repo paths when it writes them; path resolution happens later when commands compare or filter repos. The state file is especially literal: it records a timestamp, a commit per repo keyed by that stored repo path, and a `skills_run` list of the skills that succeeded. Higher-level meaning such as "was the overall update clean?" stays in the command layer.

## Important flows

### Config creation and repo membership

During `init`, `createDefaultConfig()` or `createMultiRepoConfig()` in [`../../src/config.ts`](../../src/config.ts) creates the first `.docmaint/config.yaml`. Later, [`addRepo()` in `src/config.ts`](../../src/config.ts) and [`removeRepo()` in `src/config.ts`](../../src/config.ts) update that same file by comparing repos with `path.resolve()`, even though the file keeps the user-supplied path strings.

That resolved-path comparison is the important design choice. Config stays human-editable and preserves the user's path strings, but command-level filtering and repo membership changes still behave predictably if the user passes equivalent paths in different forms.

### Baseline snapshot writing

During `run`, commands capture each in-scope repo's current commit with `getCurrentCommit()` from [`../../src/git.ts`](../../src/git.ts) before skill execution begins, then write `.docmaint/state.yaml` through `writeState()` in [`../../src/state.ts`](../../src/state.ts) after the run finishes.

The timing matters: the stored commit reflects the repository snapshot the command observed at the start of the run, while `skills_run` reflects the narrower set of primary skills that actually completed successfully.

### Incremental baseline resolution

During incremental `run`, `plan`, and `status`, commands read `.docmaint/state.yaml` unless the user supplied `--since`, fetch the stored commit for each repo, and pass it through `resolveCommit()` in [`../../src/git.ts`](../../src/git.ts).

That extra resolution step is the guardrail between durable state and current repository reality. If the stored commit is no longer available, the command can fail with a repo-specific message instead of silently diffing against the wrong point.

### Change detection and prompt memory

`getChangedFiles()` in [`../../src/git.ts`](../../src/git.ts) turns a valid baseline into the flat file list used for skill matching by diffing `since..HEAD` and returning repo-relative paths.

Separately, `loadMemoryFile()` and `listMemoryFiles()` in [`../../src/memory.ts`](../../src/memory.ts) expose prompt memory as raw YAML text. The runtime deliberately does not interpret that content beyond file existence. That lets skills evolve shared memory formats without adding new parser code every time a docs workflow needs another durable fact.

One subtle but important consequence: this subsystem does not define what counts as a "successful" run. Commands still write state after `run` even if some skills fail; the success signal is only the narrower `skills_run` list.

## Dependencies and boundaries

This subsystem depends on:

- the filesystem and YAML parsing for `.docmaint/` files
- the `git` executable for commit and diff queries

It does not know anything about skills, prompt templates, or child-process protocols beyond returning plain data to callers.

Almost every other subsystem depends on it:

- commands need config, state, and changed files
- the prompt builder needs memory files
- skill matching depends on the changed-file lists this subsystem produces

If a change affects on-disk repo metadata, baseline semantics, memory file access, or the exact git queries used to compute scope, it belongs here. If it affects how that data is turned into prompts or which skills consume it, it belongs in neighboring subsystems.
