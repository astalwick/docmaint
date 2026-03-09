---
name: next-product-surface
overview: 'Define the next meaningful chunk of work for docmaint: improve inspectability, operator controls, and maintenance UX without introducing a larger planning or backend abstraction layer.'
todos:
  - id: phase1-preview
    content: Add `diff`, `update --since`, and richer status planning output
    status: pending
  - id: phase2-overrides
    content: Add per-run `--agent` and `--docs-dir` overrides
    status: pending
  - id: phase3-refresh-skills
    content: Add a command to copy missing built-in skills without rerunning docs
    status: pending
  - id: phase4-ux
    content: Add init-time gitignore guidance and polish command output
    status: pending
isProject: false
---

# Next Plan: Operator Surface

## Goal

Take `docmaint` from “core loop works” to “practical daily tool” by adding preview/inspection commands, a few important CLI controls, and one maintenance command for built-in skills. Keep the code flat and file-first.

## Why This Chunk

The core loop already exists: `init`, `update`, `status`, skill matching, and multi-repo support are in place. The highest-value remaining work is making runs easier to inspect, control, and maintain.

This plan deliberately avoids larger architecture jumps like cross-repo system docs, subsystem planning, backend adapters, verification layers, or durable memory.

## Phase 1: Preview And Baseline Control

Deliver a useful “inspect before running” surface.

Files likely involved:

- [src/commands/diff.ts](/Users/arlen/dev/docmaint/src/commands/diff.ts)
- [src/commands/update.ts](/Users/arlen/dev/docmaint/src/commands/update.ts)
- [src/commands/status.ts](/Users/arlen/dev/docmaint/src/commands/status.ts)
- [src/cli.ts](/Users/arlen/dev/docmaint/src/cli.ts)
- [src/git.ts](/Users/arlen/dev/docmaint/src/git.ts)

What to build:

- Add `docmaint diff`.
- Show per repo:
  - baseline commit being compared, and whether it came from state or `--since`
  - changed files since baseline
  - matched skills
  - why each skill matched:
    - which changed files matched
    - which `file_patterns` matched
  - which target docs that skill may update
  - explicit note when nothing matches
- Add `update --since <commit>` to override the stored baseline for that run only.
- Make `update --since` semantics explicit:
  - planning and changed-file matching use the provided commit instead of `.docmaint/state.yaml`
  - if the run succeeds, state still advances to the current HEAD, just like a normal update
  - if the provided commit is invalid or not available in the repo, fail clearly before invoking the agent
  - if there is no prior state but `--since` is provided, allow the run using that commit as the baseline
- Reuse the same planning logic in `status` so it can show which skills would run right now from the stored baseline.
- Tighten update behavior so the baseline used for a run is always printed before any agent work starts.

Verification target:

- A user can run `docmaint diff` and understand exactly what `update` would do before invoking the agent.
- A user can run `docmaint update --since <commit>`, know exactly which baseline is being used, and still end with state updated to the new HEAD after a successful run.

## Phase 2: Runtime Overrides

Add the most practical operator controls, but only the ones that stay simple.

Files likely involved:

- [src/commands/init.ts](/Users/arlen/dev/docmaint/src/commands/init.ts)
- [src/commands/update.ts](/Users/arlen/dev/docmaint/src/commands/update.ts)
- [src/config.ts](/Users/arlen/dev/docmaint/src/config.ts)
- [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts)

What to build:

- Add `--agent <cli>` to `init` and `update` as a per-run override.
- Add `--docs-dir <path>` to `init` and `update` as a per-run override.
- Keep config file behavior unchanged unless there is already a clear, simple reason to persist overrides.
- Make prompt assembly and command output reflect the effective agent and docs dir for that run.

Verification target:

- A user can test another agent CLI or write docs to a temporary location without editing config.

## Phase 3: Skills Maintenance UX

Make built-in skills easier to keep current.

Files likely involved:

- [src/commands/refresh-skills.ts](/Users/arlen/dev/docmaint/src/commands/refresh-skills.ts)
- [src/skills.ts](/Users/arlen/dev/docmaint/src/skills.ts)
- [src/cli.ts](/Users/arlen/dev/docmaint/src/cli.ts)

What to build:

- Add a small command that copies any missing built-in skills into `.docmaint/skills/` without running the agent.
- Keep it non-destructive, matching the existing `copyBuiltinSkills()` behavior.
- Print what was added and what was skipped.

Verification target:

- A user who initialized the repo on an older version can refresh skills without rerunning `init` or documentation generation.

## Phase 4: Small UX Polish

Finish the plan with one low-risk improvement that helps real users immediately.

Files likely involved:

- [src/commands/init.ts](/Users/arlen/dev/docmaint/src/commands/init.ts)
- [.gitignore](/Users/arlen/dev/docmaint/.gitignore)
- [docs/next.md](/Users/arlen/dev/docmaint/docs/next.md)

What to build:

- Add simple `.gitignore` guidance during `init` so users understand that generated docs and `.docmaint/` will usually be committed in a real project.
- Keep this as guidance only, not automatic rewriting of user files.

Verification target:

- First-time setup produces fewer confusing surprises about what should or should not be committed.

## Testing Strategy

Prefer short integration-style tests where possible.

Files likely involved:

- [src/git.test.ts](/Users/arlen/dev/docmaint/src/git.test.ts)
- [src/config.test.ts](/Users/arlen/dev/docmaint/src/config.test.ts)
- [src/skills.test.ts](/Users/arlen/dev/docmaint/src/skills.test.ts)
- new command-focused tests under [src/](/Users/arlen/dev/docmaint/src)

Focus tests on:

- `diff` output behavior for matching and non-matching skills
- `update --since` baseline selection
- `update --since` failure for invalid or unknown commits
- `update --since` behavior when there is no prior state file
- per-repo planning output when some repos have matches and others do not
- per-run override behavior for `--agent` and `--docs-dir`
- refresh-skills copying missing skills without overwriting customized ones

## Explicitly Deferred

Keep these out of this plan:

- true `--dry-run`
- `subsystem-deep-dive`
- `service-interactions`
- cross-repo system-level documentation pass
- validation/verification of agent-written docs
- larger agent backend abstraction for Codex and others
- repo memory, task queues, or staleness systems

## Notes

Current code already has the right building blocks to support this chunk without refactoring:

- [src/commands/update.ts](/Users/arlen/dev/docmaint/src/commands/update.ts) already computes changed files and matched skills
- [src/skills.ts](/Users/arlen/dev/docmaint/src/skills.ts) already handles skill matching and skill copying
- [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts) already accepts agent and prompt inputs directly

That makes this a good “useful results every phase” plan without adding a new architectural layer.
