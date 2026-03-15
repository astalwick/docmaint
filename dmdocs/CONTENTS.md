# Contents

These docs describe the design, architecture, and conventions of `docmaint`, a CLI that keeps repository documentation in sync with code changes.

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
| [overview.md](overview.md) | Stack, project layout, build/test setup, and key source entry points |
| [architecture.md](architecture.md) | Component breakdown, interaction model, data flow for init/run/plan, and key design decisions |

### Patterns

| File | Description |
|------|-------------|
| [patterns/code-shape.md](patterns/code-shape.md) | Module style: flat files, explicit command orchestration, narrow helpers, naming conventions |
| [patterns/selection-and-overrides.md](patterns/selection-and-overrides.md) | How run/plan/status select repos and skills, override precedence, and primary-then-final ordering |
| [patterns/data-and-files.md](patterns/data-and-files.md) | File-first state conventions: YAML formats for config, state, skills, mixins, and memory |
| [patterns/errors-and-output.md](patterns/errors-and-output.md) | Error handling style: early returns with user messages over exceptions, output conventions |
| [patterns/testing.md](patterns/testing.md) | Test patterns: filesystem-first data tests, command mocking, and test organization |

### Subsystems

| File | Description |
|------|-------------|
| [subsystems/command-orchestration.md](subsystems/command-orchestration.md) | CLI command layer: init, run, plan, status, and config maintenance commands |
| [subsystems/repo-state-and-change-tracking.md](subsystems/repo-state-and-change-tracking.md) | Durable state: config, baseline commits, memory files, and git change detection |
| [subsystems/skill-and-mixin-registry.md](subsystems/skill-and-mixin-registry.md) | Workflow registry: skill/mixin formats, loading, matching, and built-in copying |
| [subsystems/prompt-and-agent-execution.md](subsystems/prompt-and-agent-execution.md) | Agent integration: prompt assembly, backend dispatch, stream parsing, and post-pass execution |
