# Data And Files

See [../architecture.md](../architecture.md) for the high-level data flow. This doc focuses on the recurring file and data-shape conventions behind it.

## The system is file-first

Most durable state lives in normal repo files under `.docmaint/`:

- config in [src/config.ts](../../src/config.ts): `.docmaint/config.yaml`
- run state in [src/state.ts](../../src/state.ts): `.docmaint/state.yaml`
- prompt memory in [src/memory.ts](../../src/memory.ts): `.docmaint/memory/*.yaml`
- project-local workflow definitions in [src/skills.ts](../../src/skills.ts) and [src/mixins.ts](../../src/mixins.ts): `.docmaint/skills/*/SKILL.md` and `.docmaint/mixins/*/MIXIN.md`

Built-in skills and mixins live in [`skills/`](../../skills) and [`mixins/`](../../mixins). `copyBuiltinSkills()` and `copyBuiltinMixins()` copy them into `.docmaint/` without overwriting local edits by default, while `refresh-skills --replace` uses `copyBuiltinSkills(..., { replace: true })` when the user explicitly wants built-ins to win.

## Missing and invalid are treated differently

The repo makes a clear distinction between "not there yet" and "present but malformed."

- Missing config or state is normal during bootstrap, so `loadConfig()` and `loadState()` return `null`.
- Missing memory files or directories are also normal, so `loadMemoryFile()` returns `""` and `listMemoryFiles()` returns `[]`.
- Present but invalid files are treated as errors. `loadConfig()` throws if required keys are missing, and `loadSkill()` / `loadMixin()` throw if frontmatter is missing required fields.

That pattern keeps first-run flows simple without pretending bad on-disk data is acceptable.

## Path resolution happens at the edges

Path helpers usually take a `root` and derive a concrete location from it:

- `configDir()` and `configPath()` in [src/config.ts](../../src/config.ts)
- `memoryDir()` in [src/memory.ts](../../src/memory.ts)
- `projectSkillsDir()` in [src/skills.ts](../../src/skills.ts)
- `projectMixinsDir()` in [src/mixins.ts](../../src/mixins.ts)

Commands then resolve repo paths when they are about to interact with the filesystem or git. `registerRunCommand()`, `registerPlanCommand()`, and `registerStatusCommand()` in [src/commands/run.ts](../../src/commands/run.ts), [src/commands/plan.ts](../../src/commands/plan.ts), and [src/commands/status.ts](../../src/commands/status.ts) all turn `--repo` inputs and configured repo paths into absolute paths before comparing them. `addRepo()` and `removeRepo()` in [src/config.ts](../../src/config.ts) follow the same pattern when checking whether a repo is already present.

The important split is:

- config and state keep the user-facing repo path strings such as `"."` or `"apps/gateway"`
- comparisons use `path.resolve()` at the boundary so relative spelling differences do not create duplicate entries or missed filters

See [selection-and-overrides.md](selection-and-overrides.md) for the broader command-layer selection rules built on top of that path convention.

## Repo entries stay close to the config file

`Config` in [src/config.ts](../../src/config.ts) stores repos as small `{ path, name? }` objects. `createMultiRepoConfig()` keeps the original path string and derives a display `name` from the basename. `addRepo()` does the same unless the caller passes `--name`.

That same configured `repo.path` string is reused as the state key in `State` from [src/state.ts](../../src/state.ts). `registerRunCommand()` in [src/commands/run.ts](../../src/commands/run.ts) reads and writes `state.last_run.repos[repo.path]`, and when `--repo` narrows the run it preserves the commit entries for repos that were out of scope.

This is a recurring file-shape choice in the repo: preserve the small, inspectable on-disk shape even when command logic needs a resolved absolute path for comparison.

## Persisted shapes are small and close to disk

The repo does not transform YAML into a separate "internal model." The TypeScript types mostly match the file shape directly.

Examples:

- `Config` in [src/config.ts](../../src/config.ts) maps directly to `agent`, `docs_dir`, and `repos`.
- `State` in [src/state.ts](../../src/state.ts) maps directly to `last_run.timestamp`, `last_run.repos`, and `last_run.skills_run`.
- `SkillFrontmatter` and `MixinFrontmatter` in [src/skills.ts](../../src/skills.ts) and [src/mixins.ts](../../src/mixins.ts) mirror markdown frontmatter keys.

This makes the files easy to inspect and keeps serialization logic thin.

## Skill and mixin definitions are markdown with frontmatter

The core domain format is "directory plus one markdown file":

- `SKILL.md` for skills
- `MIXIN.md` for mixins

`loadSkill()` and `loadMixin()` in [src/skills.ts](../../src/skills.ts) and [src/mixins.ts](../../src/mixins.ts):

- normalize line endings
- split frontmatter from body with a regex
- parse the frontmatter as YAML
- keep the body as plain markdown text

This is a recurring design choice across the repo: use simple file formats the user can edit directly.

## Memory is intentionally opaque

`docmaint` does not parse memory YAML into typed objects. `loadMemoryFile()` in [src/memory.ts](../../src/memory.ts) reads the file as raw text, and `buildSkillInstructions()` in [src/agent.ts](../../src/agent.ts) injects that text into the prompt.

That means memory is a shared contract between skills and the agent prompt, not a schema the CLI enforces.

## Defaults live in code, most overrides stay per-run

`DEFAULT_CONFIG` in [src/config.ts](../../src/config.ts) is the source of truth for the default agent, docs directory, and single-repo setup.

Runtime overrides are handled at the command layer and usually are not written back to `config.yaml`:

- [src/commands/run.ts](../../src/commands/run.ts) accepts `--agent`, `--model`, `--effort`, and `--docs-dir` as one-run overrides.
- [src/commands/run.ts](../../src/commands/run.ts) and [src/commands/plan.ts](../../src/commands/plan.ts) accept `--since` to override the git baseline for the current invocation.
- [src/commands/run.ts](../../src/commands/run.ts), [src/commands/plan.ts](../../src/commands/plan.ts), and [src/commands/status.ts](../../src/commands/status.ts) accept `--repo <path...>` to narrow which configured repos are in scope for the current invocation.

The main exceptions are setup and config-editing commands:

- `init --repo` in [src/commands/init.ts](../../src/commands/init.ts) calls `createMultiRepoConfig()` in [src/config.ts](../../src/config.ts), which writes a new multi-repo config.
- `init --docs-dir` writes the configured docs directory on first setup.
- `add-repo` and `remove-repo` in [src/commands/add-repo.ts](../../src/commands/add-repo.ts) and [src/commands/remove-repo.ts](../../src/commands/remove-repo.ts) persist config changes immediately.

See [selection-and-overrides.md](selection-and-overrides.md) for the current precedence rules between config, skill frontmatter, and CLI flags.

## Honest note on inconsistency

The repo is consistent about file-backed state, but it is lighter about schema validation. `loadConfig()` validates required keys, while `loadState()` trusts the YAML shape and casts it. If you add a new persisted format, follow the existing boundary's needs rather than trying to standardize everything at once.
