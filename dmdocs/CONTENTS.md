# Contents

These docs describe the architecture, patterns, and subsystems of `docmaint`, a TypeScript CLI that maintains repository documentation using an external AI agent.

## Suggested reading order

1. **[README.md](README.md)** — what the tool does, how to install and use it
2. **[overview.md](overview.md)** — stack, project structure, and key entry points
3. **[architecture.md](architecture.md)** — components, data flow, and design decisions
4. **Patterns** — recurring conventions across the codebase
5. **Subsystems** — deep dives into each major module group

## Table of contents

### Top-level

| File | Description |
|------|-------------|
| [README.md](README.md) | User-facing guide: installation, commands, configuration, skills, and typical workflow |
| [overview.md](overview.md) | Project summary with the tech stack, directory layout, getting started steps, and key source entry points |
| [architecture.md](architecture.md) | Component map, dependency directions, setup and run data flows, and external dependencies |

### Patterns

| File | Description |
|------|-------------|
| [patterns/code-shape.md](patterns/code-shape.md) | Flat module style, explicit command orchestration, literal naming, and camelCase/snake_case conventions |
| [patterns/data-and-files.md](patterns/data-and-files.md) | File-first state under `.docmaint/`, path resolution at edges, persisted YAML shapes, and skill/mixin formats |
| [patterns/selection-and-overrides.md](patterns/selection-and-overrides.md) | Repo filtering by resolved path, skill selection modes across commands, execution ordering, and override precedence |
| [patterns/errors-and-output.md](patterns/errors-and-output.md) | Missing-vs-invalid distinction, `process.exitCode` convention, console output style, and agent progress summarization |
| [patterns/testing.md](patterns/testing.md) | Filesystem-first tests for data modules, mocked commands for CLI orchestration, and real git subprocesses |

### Subsystems

| File | Description |
|------|-------------|
| [subsystems/command-orchestration.md](subsystems/command-orchestration.md) | CLI command layer: bootstrap, execution, read-only inspection, and config maintenance flows |
| [subsystems/repo-state-and-change-tracking.md](subsystems/repo-state-and-change-tracking.md) | Config, state, memory, and git modules that provide incremental baselines and changed-file lists |
| [subsystems/skill-and-mixin-registry.md](subsystems/skill-and-mixin-registry.md) | Skill and mixin loading, picomatch-based file-pattern matching, and non-destructive built-in copying |
| [subsystems/prompt-and-agent-execution.md](subsystems/prompt-and-agent-execution.md) | Prompt rendering with template variables, Claude/Codex backend dispatch, stream parsing, and snapshot-based post-passes |
