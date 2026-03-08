---
name: multi-backend-agent
overview: Define the next meaningful product slice around real multi-backend agent support, with Codex as the next concrete backend and a minimal abstraction that keeps the code flat.
todos:
  - id: phase1-boundary
    content: Refactor `src/agent.ts` into a thin multi-backend dispatcher while keeping Claude working
    status: pending
  - id: phase2-codex
    content: Implement Codex as a supported backend for real `init` and `update` runs
    status: pending
  - id: phase3-output
    content: Add backend-specific progress/final-output handling so both Claude and Codex are usable
    status: pending
  - id: phase4-selection
    content: Add clean CLI/config backend selection with `--agent` override
    status: pending
  - id: phase5-tests
    content: Add focused tests for backend selection, invocation, and failure paths
    status: pending
isProject: false
---

# Next Plan: Multi-Backend Agent Support

## Goal

Move `docmaint` meaningfully closer to the product described in `spec.md` by making the agent layer real instead of Claude-first. The outcome of this plan is: Claude still works, Codex becomes a supported backend, and backend-specific invocation/progress lives behind a very small boundary.

This is product work, not UI polish. It expands who can use the tool and makes the core “delegate to an existing coding-agent CLI” model true in practice.

## Why This Chunk

Right now the product claim in [docs/spec.md](/Users/arlen/dev/docmaint/docs/spec.md) is stronger than the implementation:

- the spec says `docmaint` works with existing agent CLIs like Claude Code and Codex CLI
- the current code in [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts) is effectively Claude-specific, with only a generic passthrough fallback for anything else

That makes backend support the right next chunk:

- it is central to the product, not a nice-to-have
- it has clear boundaries
- each phase can end in a usable state
- it avoids overreaching into bigger planning/memory systems too early

## Phase 1: Make The Agent Boundary Real

Stabilize the current agent layer so multiple backends can fit without turning the codebase into a framework.

Files likely involved:

- [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts)
- [src/agent.test.ts](/Users/arlen/dev/docmaint/src/agent.test.ts)
- [src/config.ts](/Users/arlen/dev/docmaint/src/config.ts)

What to build:

- Split backend selection from backend execution inside `agent.ts`.
- Keep one small exported surface: prompt in, working dir in, agent name in, exit code out.
- Add simple backend detection for known CLIs: `claude` and `codex`.
- Move Claude-specific command assembly and stream parsing into Claude-specific functions.
- Define the smallest useful internal contract for backends:
  - how to build CLI args
  - whether the backend supports structured streaming
  - how to print progress and final text
- Keep this as plain functions, not classes, registries, or plugin systems.

Verification target:

- Claude behavior still works after the refactor.
- The code has an obvious place to add Codex without adding a second layer of branching all over the file.

## Phase 2: Add Real Codex Invocation

Support Codex as a first-class backend for actual documentation runs.

Files likely involved:

- [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts)
- [src/commands/init.ts](/Users/arlen/dev/docmaint/src/commands/init.ts)
- [src/commands/update.ts](/Users/arlen/dev/docmaint/src/commands/update.ts)
- [src/agent.test.ts](/Users/arlen/dev/docmaint/src/agent.test.ts)

What to build:

- Implement a Codex-specific invocation path in `agent.ts`.
- Map the current `docmaint` execution model onto Codex CLI:
  - prompt passing
  - working directory
  - tool access / sandbox expectations if supported
  - exit code handling
- Keep the same prompt-building functions for now unless Codex needs a small wrapper adjustment.
- Make `config.agent: codex` a supported and tested configuration value.
- Fail clearly for unknown agent names instead of quietly treating them like a best-effort shell passthrough.

Verification target:

- A user can set `agent: codex` in config and run `docmaint init` or `docmaint update` successfully.
- Failures are obvious when the configured backend is unsupported or missing.

## Phase 3: Backend-Specific Progress And Output

Make both backends feel usable during long runs.

Files likely involved:

- [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts)
- [src/agent.test.ts](/Users/arlen/dev/docmaint/src/agent.test.ts)

What to build:

- Keep Claude streaming progress working.
- Add Codex-specific output handling:
  - if Codex exposes structured output, parse and print simple progress lines
  - otherwise, implement the simplest readable fallback that still shows meaningful progress and final output
- Normalize the user-facing output style so backend differences do not leak too much into normal `docmaint` use.
- Make backend-specific parsing isolated to backend-specific functions.

Verification target:

- A Claude run and a Codex run both show understandable progress and final output.
- `init` and `update` do not need to know which backend is active.

## Phase 4: User-Facing Backend Selection

Expose backend choice cleanly at the CLI/config layer.

Files likely involved:

- [src/commands/init.ts](/Users/arlen/dev/docmaint/src/commands/init.ts)
- [src/commands/update.ts](/Users/arlen/dev/docmaint/src/commands/update.ts)
- [src/config.ts](/Users/arlen/dev/docmaint/src/config.ts)
- [docs/spec.md](/Users/arlen/dev/docmaint/docs/spec.md)

What to build:

- Add per-run `--agent <cli>` override for `init` and `update` as part of backend support, not as standalone UX polish.
- Make command output show which backend is being used when a run starts.
- Keep config defaults simple: default to `claude`, override when explicitly requested.
- Document the supported backends and any known differences.

Verification target:

- A user can keep `claude` in config, try `docmaint update --agent codex`, and switch back without editing files.

## Phase 5: Backend Confidence Tests

Add enough test coverage that backend work stays safe as the product grows.

Files likely involved:

- [src/agent.test.ts](/Users/arlen/dev/docmaint/src/agent.test.ts)
- possibly one small command-level test file under [src/](/Users/arlen/dev/docmaint/src)

What to test:

- backend detection
- Claude arg construction and stream handling boundaries
- Codex arg construction and output handling boundaries
- unsupported backend failure path
- command-level override precedence over config

Keep tests focused on behavior that matters. Avoid snapshots of long output streams or over-testing string literals.

## Explicitly Deferred

This plan does not try to do everything needed for the full spec.

Defer for the next plan:

- `subsystem-deep-dive`
- `service-interactions`
- cross-repo system-level documentation pass
- verification of agent-written markdown quality
- dry-run / diff / richer status surfaces
- repo memory, staleness tracking, or work queues
- native provider API backend

## Notes

Important constraint for implementation:

- keep the backend layer thin and concrete
- no plugin architecture
- no class hierarchy
- no speculative provider abstraction beyond what Claude and Codex both actually need

A good end state for this plan is that [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts) reads like a small dispatcher with two obvious backends, and the rest of the codebase barely changes.
