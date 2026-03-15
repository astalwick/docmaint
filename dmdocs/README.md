# Documentation Guide

These docs explain how `docmaint` is structured, how it decides what documentation work to run, and the code and testing patterns the repo follows.

## Suggested Reading Order

1. [overview.md](overview.md) - Start here for the CLI's purpose, stack, project layout, and normal workflow.
2. [architecture.md](architecture.md) - Read the end-to-end system map, major components, and data flow.
3. [patterns/code-shape.md](patterns/code-shape.md) - Learn the repo's preferred module style, naming, and orchestration shape.
4. [patterns/data-and-files.md](patterns/data-and-files.md) - Understand the file-backed formats, path rules, and persisted data conventions.
5. [patterns/errors-and-output.md](patterns/errors-and-output.md) - See how commands fail, report progress, and surface external-tool output.
6. [patterns/testing.md](patterns/testing.md) - Review the test styles used for filesystem modules, commands, and process boundaries.
7. [subsystems/command-orchestration.md](subsystems/command-orchestration.md) - Follow how CLI commands coordinate config, matching, passes, and state writes.
8. [subsystems/repo-state-and-change-tracking.md](subsystems/repo-state-and-change-tracking.md) - Understand config, state, memory, and git-backed change detection.
9. [subsystems/skill-and-mixin-registry.md](subsystems/skill-and-mixin-registry.md) - See how skills and mixins are stored, loaded, copied, and matched.
10. [subsystems/prompt-and-agent-execution.md](subsystems/prompt-and-agent-execution.md) - Finish with prompt building, backend invocation, docs snapshots, and post-pass review.

## Table Of Contents

- [overview.md](overview.md) - Introduces `docmaint`, its CLI workflow, runtime stack, repo layout, and key entry points.
- [architecture.md](architecture.md) - Maps the full system, from commands and state to skill matching, prompt rendering, and agent runs.
- [patterns/code-shape.md](patterns/code-shape.md) - Describes the repo's preference for flat modules, explicit command files, narrow helpers, and literal names.
- [patterns/data-and-files.md](patterns/data-and-files.md) - Explains the file-first design around `.docmaint/`, YAML-backed shapes, path helpers, and opaque memory files.
- [patterns/errors-and-output.md](patterns/errors-and-output.md) - Covers fail-fast command behavior, exit-code conventions, console output, and summarized agent progress.
- [patterns/testing.md](patterns/testing.md) - Summarizes the current suite's filesystem-first module tests, mocked command tests, and external-process boundary tests.
- [subsystems/command-orchestration.md](subsystems/command-orchestration.md) - Details how `init`, `update`, `status`, `diff`, `ls`, and `refresh-skills` coordinate the runtime.
- [subsystems/repo-state-and-change-tracking.md](subsystems/repo-state-and-change-tracking.md) - Details how config, run state, memory files, and git baselines support incremental updates.
- [subsystems/skill-and-mixin-registry.md](subsystems/skill-and-mixin-registry.md) - Details the repo-local workflow registry, frontmatter contract, match rules, and built-in copy behavior.
- [subsystems/prompt-and-agent-execution.md](subsystems/prompt-and-agent-execution.md) - Details prompt assembly, backend selection, stream parsing, touched-doc detection, and follow-up passes.
