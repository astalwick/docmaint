# Code Shape

See [../architecture.md](../architecture.md) for the component map. This doc is about the style those components use.

## Flat, file-sized modules

The repo strongly prefers small modules with direct exports over layers, classes, or shared "manager" objects.

- [src/config.ts](../../src/config.ts), [src/state.ts](../../src/state.ts), and [src/memory.ts](../../src/memory.ts) each own one file-backed concern and expose a few obvious functions such as `loadConfig()`, `writeState()`, and `listMemoryFiles()`.
- [src/git.ts](../../src/git.ts) follows the same "small boundary" style for shelling out to git with `getCurrentCommit()`, `resolveCommit()`, and `getChangedFiles()`.
- [src/skills.ts](../../src/skills.ts) and [src/mixins.ts](../../src/mixins.ts) follow the same pattern: parse one domain format, list entries, load entries, and copy built-ins.

There is very little indirection. If a function needs something, it usually imports that module directly and calls it.

## Commands do orchestration themselves

The command files are intentionally explicit. `registerRunCommand()` in [src/commands/run.ts](../../src/commands/run.ts), `registerPlanCommand()` in [src/commands/plan.ts](../../src/commands/plan.ts), and `registerStatusCommand()` in [src/commands/status.ts](../../src/commands/status.ts) read almost like scripts:

1. load config and state
2. filter skills
3. inspect git state
4. print what they found
5. maybe build prompts and run passes
6. maybe write state

`registerInitCommand()` in [src/commands/init.ts](../../src/commands/init.ts) has the same style, but its script is now "create or reuse config, copy built-ins, create memory, then stop." The execution lifecycle lives in `run`, while `plan` and `status` duplicate the selection steps in read-only form. That overlap looks intentional. The codebase prefers readable repetition over pulling repo filtering, baseline handling, and skill selection into a generic runner too early.

## Helper functions stay narrow

Helpers exist, but they usually wrap one concrete job:

- The prompt builders in [src/agent.ts](../../src/agent.ts) and [src/pass.ts](../../src/pass.ts) each build one concrete prompt shape on top of `renderPrompt()`. They follow a `build[Context][Scope]Prompt` naming pattern: `buildUpdatePrompt()`, `buildCrossRepoUpdatePrompt()`, `buildFinalRepoPrompt()`, `buildFinalCrossRepoPrompt()`, and `buildPostPassPrompt()`.
- `snapshotDocsDir()` and `diffSnapshots()` in [src/pass.ts](../../src/pass.ts) only detect touched Markdown files.
- `matchSkills()` and `explainSkillMatches()` in [src/skills.ts](../../src/skills.ts) only answer "which skills match these files?" and, for `explainSkillMatches()`, "why?"

The common pattern is: keep helpers close to the boundary they simplify, and let callers compose them directly.

## Names are literal

Names usually describe the exact action being taken:

- `loadSkill()`, `loadMixin()`, `copyBuiltinSkills()`, `detectAgentBackend()`, `runAfterPasses()`
- `projectSkillsDir()` and `projectMixinsDir()` instead of a generic path utility
- `buildPostPassPrompt()` instead of a generic template renderer

If you add new code, names that mirror the file format or user-visible concept will fit better than abstract names.

## Mostly camelCase in code, snake_case in persisted data

There is a strong split between most runtime names and most on-disk field names:

- TypeScript uses camelCase: `projectSkillsDir`, `matchedFiles`, `skillsSucceeded`.
- YAML and markdown frontmatter use snake_case for multi-word keys: `docs_dir`, `file_patterns`, `after_only`, `last_run`.
- Single-word persisted keys usually stay plain: `agent`, `repos`, `path`, `name`, `scope`.

The code is not absolute about this. The command files still use local names such as `repos_to_process` in [src/commands/run.ts](../../src/commands/run.ts), [src/commands/plan.ts](../../src/commands/plan.ts), and [src/commands/status.ts](../../src/commands/status.ts). The stable convention is narrower: persisted shapes tend to preserve the file format's snake_case, while exported runtime APIs usually read like normal TypeScript.

Examples:

- `Config` in [src/config.ts](../../src/config.ts) uses `docs_dir` because that key is written directly to YAML.
- `SkillFrontmatter` in [src/skills.ts](../../src/skills.ts) keeps frontmatter field names such as `allowed_targets` and `cross_repo`-related `scope` values close to the on-disk format.

## Plain objects over custom models

Most domain data is represented as small object literals and arrays:

- `Config`, `State`, `Skill`, `Mixin`, and `SkillMatch`
- repo lists like `Array<{ name: string; path: string }>`
- commit maps like `Record<string, { commit: string }>`

There is no rich model layer with methods. Data is loaded, passed around, and written back with minimal ceremony.

## Honest note on inconsistency

The overall style is very consistent, but command files do repeat similar option handling and per-repo loops. That does not look accidental. In this repo, that repetition is part of the style: the command should stay easy to read in one file even if another command does something similar.
