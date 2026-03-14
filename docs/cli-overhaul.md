# CLI Overhaul Plan

Redesign the CLI interface for clarity, consistency, and completeness.

## Changes

| Current | Proposed | Notes |
|---------|----------|-------|
| `init` (setup + run all) | `init` (setup only, no LLM) | Config, skills, mixins, memory dir; idempotent |
| `init` + `update` (two commands) | `run` (single command) | Auto-detects full vs incremental; `--all` forces full pass |
| `diff` | `plan` | Shows what would run |
| `--repos <csv>` | `-r, --repo <path...>` | Variadic flag, matches `--skill` pattern |
| `status` (no opts) | Add `--repo` and `--skill` filters | Consistency with `plan`/`run` |
| `--effort` validation | Pass through as-is | Agent owns valid values |
| `refresh-skills` (no replace) | Add `--replace` flag | Overwrites existing with built-in versions |
| No repo management | `add-repo <path> [--name <name>]` | Appends to config, defaults name to basename |
| No repo removal | `remove-repo <path>` | Removes from config |
| `update` requires state with `--skill` | `run --skill` works without state | Explicit skill selection bypasses baseline requirement |
| No output control | `--verbose` / `--quiet` flags on `run` | Control agent progress output |

## Command reference (proposed)

### `docmaint init`

Setup only. Creates config, copies skills/mixins, creates memory dir. No LLM invocation. Idempotent — re-running says "already exists, skipping" for each component.

If config already exists, `--repo` and `--docs-dir` are ignored with a message: "config already exists, use `add-repo` to modify." `init` is idempotent for setup, not for reconfiguration.

```
docmaint init
docmaint init --repo ../api --repo ../web
```

Options:
- `-r, --repo <path...>` — repo paths to include in config (default: `.`)
- `--docs-dir <path>` — override docs directory in generated config

### `docmaint run`

Single command replacing both `init` and `update`. Runs skills through the agent.

- If no state exists (first run), runs all non-after-only skills (full generation).
- If state exists, computes changed files and runs only matching skills (incremental update).
- `--all` forces a full pass regardless of state.
- `--skill <name>` bypasses the changed-file filter and state requirement entirely.

```
docmaint run
docmaint run --all
docmaint run --skill architecture-overview
docmaint run --repo ../api --skill docs-index
docmaint run --agent codex --model gpt-4o
```

Options:
- `--all` — run all skills, ignore changed-file filtering
- `-s, --skill <name...>` — run only named skill(s), no state required
- `-r, --repo <path...>` — filter to named repo(s)
- `--agent <cli>` — override agent CLI
- `--model <model>` — override model
- `--effort <level>` — override effort level (passed through to agent)
- `--docs-dir <path>` — override docs directory
- `--since <commit>` — override baseline commit
- `--verbose` — show detailed agent progress
- `--quiet` — suppress agent progress output

### `docmaint plan`

Replaces `diff`. Shows what `run` would do: which repos have changes, which skills would trigger, which files matched. No LLM invocation.

Mirrors `run` semantics: if `--skill` is given, shows those skills would run unconditionally (no state or changed-file gating). Without `--skill`, shows the normal incremental plan based on changed files since baseline.

```
docmaint plan
docmaint plan --repo ../api
docmaint plan --skill docs-index
```

Options:
- `-r, --repo <path...>` — filter to named repo(s)
- `-s, --skill <name...>` — show named skill(s) as unconditional (mirrors `run --skill`)
- `--docs-dir <path>` — override docs directory
- `--since <commit>` — override baseline commit

### `docmaint status`

Shows current state: last run timestamp, baseline commits, how far ahead each repo is, which skills are ready.

```
docmaint status
docmaint status --repo ../api
```

Options:
- `-r, --repo <path...>` — filter to named repo(s)
- `-s, --skill <name...>` — filter to named skill(s)

### `docmaint ls`

Lists available skills and mixins. No changes.

### `docmaint refresh-skills`

Copies missing built-in skills into `.docmaint/skills`.

```
docmaint refresh-skills
docmaint refresh-skills --replace
```

Options:
- `--replace` — overwrite existing skills with built-in versions

### `docmaint add-repo <path>`

Adds a repo to the config. Requires `init` to have been run first.

```
docmaint add-repo ../api
docmaint add-repo ../api --name api-service
```

Options:
- `--name <name>` — display name for the repo (default: directory basename)

### `docmaint remove-repo <path>`

Removes a repo from the config.

```
docmaint remove-repo ../api
```

## Implementation order

1. **Rename `diff` → `plan`** — straightforward rename, update tests.
2. **Strip LLM logic from `init`** — move to setup-only, make idempotent.
3. **Create `run` command** — merge `init` run logic and `update` into one command with `--all` flag. Use the update-style prompt builders (both repo and cross-repo variants) for all runs — they handle `changed_files: n/a` gracefully for full passes.
4. **Change `--repos <csv>` → `-r, --repo <path...>`** — across all commands.
5. **Add filters to `status`** — `--repo` and `--skill`.
6. **Add `--replace` to `refresh-skills`**.
7. **Add `add-repo` and `remove-repo`** — config manipulation commands.
8. **Add `--verbose` / `--quiet` to `run`**.
9. **Remove `--effort` validation** — pass through as-is.
10. **Delete `update.ts`** — after `run` is complete and tested.
11. **Update all tests** — for renamed/merged commands.

## Files affected

- `src/cli.ts` — register new commands, remove old registrations
- `src/commands/init.ts` — strip LLM logic, setup-only
- `src/commands/update.ts` — delete after merging into `run.ts`
- `src/commands/run.ts` — new, merges init+update run logic
- `src/commands/diff.ts` → `src/commands/plan.ts` — rename
- `src/commands/status.ts` — add `--repo`/`--skill` options
- `src/commands/refresh-skills.ts` — add `--replace`
- `src/commands/add-repo.ts` — new
- `src/commands/remove-repo.ts` — new
- `src/config.ts` — add `addRepo`/`removeRepo` helpers
- `src/agent.ts` — no prompt builder changes needed (update-style builders handle full pass via `changed_files: n/a`)
- `src/pass.ts` — thread `--verbose`/`--quiet` through pass execution
- All corresponding `.test.ts` files

## Design decisions

### Repo path convention

Config stores **relative paths** (e.g. `.`, `../api`). All comparisons — `--repo` filtering, `add-repo`/`remove-repo` matching, state lookups — resolve both sides with `path.resolve()` before comparing. This is the existing pattern (see `update.ts:70-71`, `diff.ts:55-56`) and all new code follows it.
