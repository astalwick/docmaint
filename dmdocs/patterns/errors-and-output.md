# Errors And Output

## Missing setup usually returns a message, not an exception

Most command handlers check setup conditions up front and return with a short user-facing message instead of trying to recover. These paths usually do not set a non-zero exit code; they behave more like "nothing to do yet" than hard failures.

Examples:

- `registerRunCommand()` in [src/commands/run.ts](../../src/commands/run.ts) returns early when config or the project skills directory is missing, and when there are no local skills to run.
- `registerPlanCommand()` in [src/commands/plan.ts](../../src/commands/plan.ts) does the same for missing config, missing skills, and missing prior state when `--skill` is not present.
- `registerStatusCommand()` in [src/commands/status.ts](../../src/commands/status.ts) returns early when config, state, or the skills directory is missing.
- `registerLsCommand()` in [src/commands/ls.ts](../../src/commands/ls.ts) prints a single message when neither skills nor mixins exist.

This keeps the happy path obvious and makes first-run setup problems easy to understand from the CLI.

## Invalid inputs usually become exceptions or non-zero exit codes

Once the repo decides a file or command input should exist, it tends not to add defensive branching around every step.

- `loadConfig()` in [src/config.ts](../../src/config.ts) throws if the config file exists but is missing required fields.
- `loadSkill()` and `loadMixin()` in [src/skills.ts](../../src/skills.ts) and [src/mixins.ts](../../src/mixins.ts) throw for malformed frontmatter.
- `addRepo()` and `removeRepo()` in [src/config.ts](../../src/config.ts) throw when the config is missing or the requested repo change is invalid.
- `invokeAgent()` in [src/agent.ts](../../src/agent.ts) prints an error and returns exit code `1` for unsupported agent binaries.

The common style is: missing bootstrap files may be normal, but malformed or unsupported inputs are treated as real failures.

## Commands prefer `process.exitCode` over `process.exit()`

When a command wants the CLI to fail, it usually sets `process.exitCode = 1` and returns.

Examples:

- unknown `--skill` values in [src/commands/run.ts](../../src/commands/run.ts), [src/commands/plan.ts](../../src/commands/plan.ts), and [src/commands/status.ts](../../src/commands/status.ts)
- failed skill runs and failed post-passes in [src/commands/run.ts](../../src/commands/run.ts)
- invalid baseline commits caught in [src/commands/run.ts](../../src/commands/run.ts), [src/commands/plan.ts](../../src/commands/plan.ts), and [src/commands/status.ts](../../src/commands/status.ts)
- config mutation failures surfaced by [src/commands/add-repo.ts](../../src/commands/add-repo.ts) and [src/commands/remove-repo.ts](../../src/commands/remove-repo.ts)

That pattern is especially useful here because many commands are async and the tests execute them through Commander.

## Console output is the logging layer

There is no logger abstraction, log level system, or telemetry client. The code uses:

- `console.log()` for normal progress and status
- `console.error()` for failures and parser problems

The output format is human-oriented:

- short headers like `"Repo .:"`, `"Cross-repo:"`, and `"Matched skills:"`
- two-space indentation for nested status
- explicit "no-op" messages such as `"No changed files since baseline."`

Good examples are `registerStatusCommand()` in [src/commands/status.ts](../../src/commands/status.ts) and `registerPlanCommand()` in [src/commands/plan.ts](../../src/commands/plan.ts).

## Agent progress is summarized, not streamed raw

`invokeClaudeAgent()` and `invokeCodexAgent()` in [src/agent.ts](../../src/agent.ts) parse JSONL event streams and collapse them into short progress lines such as:

- `Reading file`
- `Writing file`
- `Searching files`
- `Running shell`

They also suppress repeated consecutive lines with `lastProgressLine`, then print the final agent text once the child process closes.

This is a recurring pattern in the repo: preserve the useful signal from a noisy external tool instead of exposing the raw protocol.

## Errors are not wrapped unless the command needs context

Many lower-level helpers let Node, YAML, or git errors bubble up directly:

- file reads in [src/config.ts](../../src/config.ts) and [src/memory.ts](../../src/memory.ts)
- `execFileSync()` calls in [src/git.ts](../../src/git.ts)

Commands only add `try`/`catch` where they want to convert a low-level failure into repo-specific guidance.

Current examples:

- [src/commands/run.ts](../../src/commands/run.ts), [src/commands/plan.ts](../../src/commands/plan.ts), and [src/commands/status.ts](../../src/commands/status.ts) catch commit-resolution failures so they can mention the repo path and baseline input.
- [src/commands/add-repo.ts](../../src/commands/add-repo.ts) and [src/commands/remove-repo.ts](../../src/commands/remove-repo.ts) catch config-layer errors and print the raw message directly.

## Honest note on inconsistency

The repo does not draw a perfectly strict line between stdout and stderr for every user-facing message. Most invalid inputs use `console.error()`, but `registerStatusCommand()` in [src/commands/status.ts](../../src/commands/status.ts) still reports an unavailable baseline commit with `console.log()`. The stable convention is simpler than that: messages are short, direct, and tied to the exact action that failed.
