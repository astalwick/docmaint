# Testing

See [../../TESTS.md](../../TESTS.md) for the repo's explicit testing policy. This doc covers the patterns the current test suite actually uses.

## Recurring test styles

The suite uses a few repeated approaches depending on the boundary under test.

### Filesystem-first tests for data modules

Modules that primarily read and write files are usually tested against real temp directories instead of mocks.

Examples:

- [src/config.test.ts](../../src/config.test.ts) writes config files, then reads them back through `loadConfig()`.
- [src/skills.test.ts](../../src/skills.test.ts) writes `SKILL.md` files and checks `loadSkill()`, `loadAllSkills()`, and `matchSkills()`.
- [src/mixins.test.ts](../../src/mixins.test.ts) does the same for `MIXIN.md`.
- [src/agent.test.ts](../../src/agent.test.ts) exercises prompt rendering and docs snapshots with real files on disk.

The repeated structure is:

1. make a temp directory
2. write the smallest real files needed
3. call the real exported function
4. assert on behavior
5. remove the temp directory

### Mocked command tests for CLI orchestration

The command modules have wider dependencies, so their tests usually mock imported modules and run the real Commander command.

Examples:

- [src/commands/init.test.ts](../../src/commands/init.test.ts)
- [src/commands/run.test.ts](../../src/commands/run.test.ts)
- [src/commands/status.test.ts](../../src/commands/status.test.ts)
- [src/commands/plan.test.ts](../../src/commands/plan.test.ts)
- [src/commands/refresh-skills.test.ts](../../src/commands/refresh-skills.test.ts)

These tests commonly:

- use Jest `unstable_mockModule()` to replace module boundaries
- create a real `Command`
- call `register...Command()`
- execute `program.parseAsync(...)`
- assert on which collaborators were called and on the resulting exit code or CLI output

### Mocked process-boundary tests for external tools

There is also a smaller pattern for code that shells out to an external program but still has meaningful parsing logic of its own.

Example:

- [src/agent.invoke.test.ts](../../src/agent.invoke.test.ts) mocks `spawn()`, feeds JSONL events through a fake child process, and checks the resulting progress summaries and exit handling.

This keeps the tests focused on `docmaint`'s own protocol handling without requiring a real `claude` or `codex` binary in CI.

### Real subprocess tests for git wrappers

The git boundary is treated differently from the agent boundary: [src/git.test.ts](../../src/git.test.ts) creates a real temporary repository, makes commits, and exercises `getCurrentCommit()`, `resolveCommit()`, `getChangedFiles()`, and `countCommitsAhead()` against actual `git` output.

That matches the repo's bias toward real behavior when the dependency is cheap and deterministic enough to use directly.

## Setup stays local and simple

Test helpers are small and close to the file using them:

- `makeTmpDir()` appears in many tests instead of one shared global helper
- `writeSkill()` in [src/skills.test.ts](../../src/skills.test.ts) and `writeMixin()` in [src/mixins.test.ts](../../src/mixins.test.ts) only exist where they are used

That mirrors the production code style: duplication is acceptable when it keeps a file easy to read.

## Assertions focus on behavior at boundaries

The strongest recurring assertions are about:

- on-disk file contents and round-tripping
- parsed frontmatter values
- matched skill lists
- prompt contents that form part of the agent contract
- option precedence such as `--agent`, `--docs-dir`, and `--since`
- repo filtering and cross-repo grouping
- git-derived facts such as changed files and commit distance
- whether the command preserved or rewrote file-backed state correctly
- whether the command set a non-zero exit code

This is most obvious in [src/config.test.ts](../../src/config.test.ts), [src/skills.test.ts](../../src/skills.test.ts), [src/commands/run.test.ts](../../src/commands/run.test.ts), and [src/commands/plan.test.ts](../../src/commands/plan.test.ts).

## Cleanup is explicit

Tests usually clean up with `fs.rmSync(..., { recursive: true, force: true })` in the test body or `afterEach()`. There is no elaborate shared fixture system.

## Honest note on inconsistency

The suite mostly follows the spirit of [../../TESTS.md](../../TESTS.md), but it is looser than the policy about exact strings and collaborator-level assertions. [src/commands/plan.test.ts](../../src/commands/plan.test.ts), [src/commands/refresh-skills.test.ts](../../src/commands/refresh-skills.test.ts), and [src/agent.invoke.test.ts](../../src/agent.invoke.test.ts) all check concrete output lines or exact command arguments when those are treated as part of the CLI or backend contract.
