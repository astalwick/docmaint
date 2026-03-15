# Prompt And Agent Execution

See [../architecture.md](../architecture.md) for the full end-to-end request flow and [../patterns/errors-and-output.md](../patterns/errors-and-output.md) for the repo's general approach to external-tool output and failure handling.

## Purpose

This subsystem turns a selected skill into an actual agent run. It expands prompt context from skill bodies, mixins, memory files, and run variables, invokes the configured backend, summarizes stream output for the user, and detects which Markdown files changed so follow-up passes can run.

It exists to keep the rest of the CLI independent from backend protocol details. Commands decide that a skill should run; this subsystem handles what the agent sees and how the run is observed.

## Key files

- [`../../src/agent.ts`](../../src/agent.ts) renders prompts, resolves documented template variables, chooses a backend, and parses Claude or Codex JSONL output.
- [`../../src/pass.ts`](../../src/pass.ts) wraps agent execution in a docs snapshot, computes touched Markdown files, and drives post-pass execution.
- [`../../src/memory.ts`](../../src/memory.ts) provides raw memory file contents for prompt expansion.
- [`../../src/mixins.ts`](../../src/mixins.ts) provides the included mixin bodies referenced by skills.
- [`../../skills/review/SKILL.md`](../../skills/review/SKILL.md) is the canonical example of an `after_only` post-pass skill.

## Structure

The subsystem is split into two layers because they solve different problems:

- [`../../src/agent.ts`](../../src/agent.ts) is about prompt assembly and backend protocol handling.
- [`../../src/pass.ts`](../../src/pass.ts) is about run lifecycle around the docs directory.

That split matters. Prompt rendering can stay focused on the text contract with the agent, while pass execution can stay focused on "what docs changed and should we trigger follow-up work?"

Within `src/agent.ts`, the prompt builders stay shallow:

- `buildUpdatePrompt()` fills repo-scoped variables for the main `run` path.
- `buildCrossRepoUpdatePrompt()` fills cross-repo variables for aggregated runs.
- `buildFinalRepoPrompt()` and `buildFinalCrossRepoPrompt()` fill the `{touched_files}` variable for final-pass skills that run at the end of a scope, seeing which Markdown files earlier skills produced.
- `buildPrompt()` and `buildCrossRepoPrompt()` keep the same variable-shaping model available for non-update callers.
- `renderPrompt()` prepends the global docs-directory write constraint.
- `buildSkillInstructions()` expands memory files and included mixins into the skill body.

The point is not abstraction for its own sake. It is to keep the variable-shaping logic separate from the backend invocation logic.

## Important flows

### Prompt construction

`buildSkillInstructions()` in [`../../src/agent.ts`](../../src/agent.ts):

- loads included mixins from `.docmaint/mixins`
- collects memory names from both the skill and those mixins
- reads `.docmaint/memory/*.yaml` as raw text
- inserts memory sections before the skill body
- appends mixin bodies as additional instruction sections

Two design choices matter here:

- memory stays opaque text, so the CLI does not own a schema for every prompt-side fact
- template substitution is limited to a documented set of variables (`docs_dir`, `repo_name`, `repo_path`, `changed_files`, `repos_in_scope`, `changed_files_by_repo`, `previous_skill_name`, `previous_skill_description`, `previous_skill_prompt`, `touched_files`), which keeps prompts stable and makes accidental placeholder collisions less likely

### Backend selection and execution

`detectAgentBackend()` in [`../../src/agent.ts`](../../src/agent.ts) infers whether the configured binary should be treated as Claude or Codex by checking the executable basename. `invokeAgent()` then dispatches to `invokeClaudeAgent()` or `invokeCodexAgent()`.

Each backend adapter handles its own CLI arguments and stream format, but both present the same high-level behavior to the rest of the app:

- spawn the child process in the selected working directory
- pass through optional `model` and `effort` overrides when provided (Claude supports both; Codex supports `model` only)
- parse JSONL output with `stream-json`
- collapse noisy tool events into short progress lines
- print the final agent message
- return an exit code

That keeps backend-specific protocol differences from leaking upward into the command layer. It also means backend support is intentionally narrow: a wrapper binary only works if its name still contains `claude` or `codex`.

### Pass execution and post-pass review

`runPass()` in [`../../src/pass.ts`](../../src/pass.ts) snapshots the docs directory before and after the agent run, then uses `diffSnapshots()` to identify touched Markdown files.

`runAfterPasses()` uses that touched-file list to decide whether the primary skill's declared `after` skills should run. It builds a second prompt with `buildPostPassPrompt()`, passes along the full previous prompt and touched files, and reuses the same execution path as a normal skill run.

One boundary matters here: the snapshot logic only looks at `.md` files that exist after the run. Post-pass skills are therefore triggered by added or modified docs, not deleted files or non-Markdown outputs. `runPass()` itself does not know whether a run is a full pass, an incremental pass, or a post-pass; that distinction stays in the command layer.

This is the reason review is modeled as a skill instead of a hardcoded verifier. Post-pass behavior stays composable and prompt-driven.

## Dependencies and boundaries

This subsystem depends on:

- [`../../src/skills.ts`](../../src/skills.ts) and [`../../src/mixins.ts`](../../src/mixins.ts) for skill and mixin metadata
- [`../../src/memory.ts`](../../src/memory.ts) for durable prompt context
- the command layer for choosing the working directory, docs directory, backend overrides, and which skill should run

The command layer, in turn, depends on this subsystem for all agent-facing work. Nothing else in the codebase shells out to Claude or Codex directly.

The practical boundary is: changes to prompt shape, variable expansion, backend protocols, stream parsing, docs snapshotting, or post-pass triggering belong here. Changes to which skills exist or when they are selected belong in the registry and command subsystems instead.
