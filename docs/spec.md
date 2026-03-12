# docmaint — Product Specification

## What it is

`docmaint` is an open-source CLI that generates and maintains structured markdown documentation for codebases. It shells out to an existing coding-agent CLI (Claude Code, Codex CLI) to do the actual writing. It owns the scoping, structure, and continuity.

It is a narrow tool for one job: keeping repository documentation useful and current.

Claude Code and Codex already provide strong generic agent workflows: repo-aware chat, reusable commands, automation, and recurring execution. `docmaint` is useful when it adds the repo-specific layer those tools do not naturally provide on their own: project-owned skills, git-aware update scoping, stable docs output conventions, and persistent documentation state in the repo itself.

## Who it's for

Developers who:

- work across repos they didn't write (hackathons, new team members, multi-service systems)
- want docs that stay alive without manual discipline
- already use a coding-agent CLI
- prefer markdown and git over wikis and portals

## Design principles

- **CLI-first.** No GUI, no hosted platform, no dashboard.
- **File-first.** Config, skills, state, and output are all files in the repo. Everything is inspectable and editable.
- **Delegate mode.** No API key required. The tool shells out to an installed/authenticated agent CLI.
- **Opinionated defaults.** Ships with good built-in skills. Works out of the box.
- **Minimal state.** Track just enough to know what changed since last run. No task queues, no learned-fact databases.
- **Let the agent be the agent.** Don't rebuild planning, synthesis, or code comprehension. Scope the work, hand it off, trust the result.

---

## CLI API

### `docmaint init`

Bootstrap documentation for one or more repos.

```
docmaint init                          # current repo
docmaint init --repos ../auth,../gateway,../users
docmaint init --skill architecture-overview
```

Behavior:

1. Read config (or create a default `.docmaint/config.yaml` if none exists).
2. For each repo in scope, load the relevant skills.
3. For each skill, shell out to the agent CLI with: the skill instructions, the repo's source files, and any existing docs.
4. The agent writes the initial docs.
5. Write `.docmaint/state.yaml` recording the current commit.

If docs already exist, `init` overwrites them. It is a full generation pass. Use `update` for incremental work.

Flags:

- `--repos <paths>` — Comma-separated repo paths. Overrides config.
- `--skill <name>` — Run only this skill. Can be repeated.
- `--agent <cli>` — Override which agent CLI to use (`claude`, `codex`).
- `--dry-run` — Show what would be generated without writing files.
- `--docs-dir <path>` — Override where docs are written.

### `docmaint update`

Incrementally update docs based on what changed since the last run.

```
docmaint update                        # update all docs affected by recent changes
docmaint update --skill architecture-overview
docmaint update --since abc123f
```

Behavior:

1. Read `.docmaint/state.yaml` to find the last-run commit.
2. Compute `git diff <last_commit>..HEAD` (changed files list) for each repo.
3. Determine which skills are relevant based on which files changed and what `allowed_targets` each skill covers. (This is simple file-path matching, not deep semantic analysis.)
4. For each relevant skill, shell out to the agent CLI with: the skill instructions, the diff/changed files, the existing docs, and relevant source files.
5. The agent patches the docs.
6. Update `.docmaint/state.yaml` with the new commit.

If there is no prior state (no `state.yaml`), `update` behaves like `init`.

Flags:

- `--since <commit>` — Override the baseline commit instead of reading from state.
- `--skill <name>` — Run only this skill.
- `--repos <paths>` — Limit to specific repos.
- `--agent <cli>` — Override agent CLI.
- `--dry-run` — Show what would be updated without writing files.

### `docmaint ls`

List available skills and mixins.

``` 
docmaint ls                            # list all skills and mixins
```

Output:

```
Skills:
architecture-overview     High-level architecture overview
subsystem-deep-dive       Deep dive into specific subsystems or services
shared-patterns           Document recurring patterns and conventions
repo-summary              Quick TL;DR and onboarding summary

Mixins:
subsystem-discovery       Discover and record subsystems encountered during documentation work
```

### `docmaint status`

Show the current state of documentation.

```
docmaint status
```

Output:

```
Last run: 2026-03-07T14:30:00Z (commit abc123f)
HEAD:    def456a (14 commits ahead)
Changed files since last run: 23
Repos tracked: 3
  ../auth-service    (12 files changed)
  ../gateway         (8 files changed)
  ../users           (3 files changed)
Skills that would run: architecture-overview, subsystem-deep-dive
```

### `docmaint diff`

Preview what the agent would see — the scope of work for an update.

```
docmaint diff                          # show changed files and matched skills
docmaint diff --skill architecture-overview
```

This is the lightweight alternative to a full `--dry-run`. It shows the input that would be assembled, not the output that would be generated.

---

## Project structure

### In the documented repo(s)

Docs are written to a configurable directory (default `docs/`). The tool does not prescribe internal doc structure rigidly — that's the skill's job — but the default skills produce something like:

```
docs/
  overview.md                    # repo TL;DR and onboarding summary
  architecture.md                # high-level architecture
  subsystems/
    auth.md                      # deep dive: auth subsystem
    billing.md                   # deep dive: billing
  patterns/
    error-handling.md            # shared pattern: error handling
    event-envelope.md            # shared pattern: event structure
  interactions.md                # cross-service interactions (multi-repo)
```

### In `.docmaint/`

```
.docmaint/
  config.yaml                   # project configuration
  state.yaml                    # high-water mark (last run commit, timestamp)
  memory/                       # agent-readable persistent memory stores
    subsystems.yaml
  skills/                       # skill definitions (built-in + custom)
    architecture-overview/
      SKILL.md
    subsystem-deep-dive/
      SKILL.md
    shared-patterns/
      SKILL.md
    service-interactions/
      SKILL.md
    repo-summary/
      SKILL.md
  mixins/                       # composable secondary behaviors
    subsystem-discovery/
      MIXIN.md
```

---

## Configuration

### `.docmaint/config.yaml`

```yaml
# Which agent CLI to use for writing
agent: claude

# Where to write docs (relative to this repo)
docs_dir: docs/

# Repos to document (omit for single-repo mode)
repos:
  - path: .
    name: api-gateway
  - path: ../auth-service
    name: auth
  - path: ../user-service
    name: users
  - path: ../billing
    name: billing

# Skills to use (omit to use all available skills)
# skills:
#   - architecture-overview
#   - subsystem-deep-dive
#   - repo-summary
```

Single-repo mode (no `repos` key) just documents the current repo.

Multi-repo mode documents each repo individually and also produces cross-cutting docs (interactions, system-level overview) if the relevant skills are present.

### Where config lives

The `.docmaint/` directory lives in one repo — typically the "docs repo" or the primary repo. It references other repos by relative path. This keeps the setup simple: one place to configure, one place where docs land, multiple repos as input.

---

## State

### `.docmaint/state.yaml`

```yaml
last_run:
  timestamp: 2026-03-07T14:30:00Z
  repos:
    .:
      commit: abc123f
    ../auth-service:
      commit: def456a
    ../user-service:
      commit: 789bcd0
  skills_run:
    - architecture-overview
    - subsystem-deep-dive
    - repo-summary
```

Per-repo commit tracking so that `update` can diff each repo independently.

This file is the only persistent state. No task queues, no fact stores, no run history beyond the last run.

---

## Skills

### What a skill is

A skill is a reusable documentation workflow defined in a single `SKILL.md` file. It tells the agent:

- what kind of doc to produce
- what to read
- what structure to follow
- what to preserve
- how to scope the work

Skills are not just prompts. They are structured instructions with machine-readable frontmatter and human-readable guidance.

### Skill file format

Each skill lives in `.docmaint/skills/<skill-name>/SKILL.md`.

#### Frontmatter

```yaml
---
name: architecture-overview
description: High-level architecture overview for the repository.
allowed_targets:
  - docs/architecture.md
output_mode: patch_or_create    # patch_existing | create_new | patch_or_create
file_patterns:                   # which changed files make this skill relevant
  - "src/**"
  - "lib/**"
  - "services/**"
  - "*.proto"
  - "*.graphql"
memory:                          # memory stores to include in the prompt
  - subsystems
includes:                        # mixins whose instructions should be appended
  - subsystem-discovery
---
```

Fields:

- `name` — Identifier for the skill.
- `description` — One-line human-readable description.
- `allowed_targets` — Which doc files this skill may create or modify. Supports globs.
- `output_mode` — Whether the skill patches an existing doc, creates a new one, or either.
- `file_patterns` — Glob patterns for source files. If any changed files match, this skill is relevant during `update`. If omitted, the skill is on-demand only.
- `memory` — Names of memory stores under `.docmaint/memory/` whose YAML contents should be included in the prompt.
- `includes` — Names of mixins under `.docmaint/mixins/` whose bodies should be appended to the skill instructions.

That's the full frontmatter. No input schemas, no output schemas, no version numbers, no trigger condition enums.

#### Body

The body is structured markdown that the agent receives as its instructions. It should contain:

- **Purpose** — What this doc is for and what questions it should answer.
- **When to use** — When this skill applies and when it doesn't.
- **Required behavior** — Step-by-step instructions for the agent.
- **Output expectations** — What the resulting doc should look like, suggested sections.
- **Style rules** — Tone, length, level of detail.
- **Editing constraints** — What to preserve, what not to touch.

These sections are guidance for the agent, not machine-parsed. The agent reads them as instructions.

Skill bodies can also reference prompt variables. `docmaint` replaces documented variables in the skill body and included mixin bodies before invoking the agent. Unknown variables are left unchanged so broken templates are obvious.

Supported variables:

- Always available: `{docs_dir}`
- Repo-scoped: `{repo_name}`, `{repo_path}`
- Repo update: `{changed_files}`
- Cross-repo init: `{repos_in_scope}`
- Cross-repo update: `{changed_files_by_repo}`
- After-pass: `{previous_skill_name}`, `{previous_skill_description}`, `{previous_skill_prompt}`, `{touched_files}`

Values are always plain strings. List-shaped values are preformatted by `docmaint` as readable bullet lists before substitution.

### Built-in skills

`docmaint` ships with a default set of skills that cover the most common documentation needs:

#### `repo-summary`
- Produces a quick TL;DR and onboarding guide.
- Target: `docs/overview.md`
- Relevant for: any significant code change.

#### `architecture-overview`
- Produces a high-level architecture doc: major subsystems, boundaries, data flows, key dependencies.
- Target: `docs/architecture.md`
- Relevant for: changes to service boundaries, module structure, major new components.
- Includes the `subsystem-discovery` mixin so it can record newly encountered subsystems while doing architecture work.

#### `subsystem-deep-dive`
- Produces focused deep-dive docs for the subsystems recorded in memory.
- Target: `docs/subsystems/<name>.md`
- Relevant for: significant changes within a subsystem.
- Reads `.docmaint/memory/subsystems.yaml` and can also update that memory via the `subsystem-discovery` mixin.
- On update, the agent uses subsystem `file_patterns` from memory plus the changed files list to decide which subsystem docs need attention.

#### `shared-patterns`
- Documents recurring patterns and conventions (error handling, event structure, DI patterns, etc.).
- Target: `docs/patterns/<name>.md`
- Relevant for: changes that establish or modify cross-cutting patterns.

#### `service-interactions`
- Documents how services communicate: API contracts, event flows, shared data, failure modes.
- Target: `docs/interactions.md`
- Relevant for: changes to service boundaries, API schemas, event contracts. Multi-repo only.

### Custom skills

Users can:

- Edit built-in skills to match their preferences.
- Add new skills by creating a new directory under `.docmaint/skills/` with a `SKILL.md`.
- Remove skills they don't want by deleting the directory.
- Org-level skills can be distributed by copying the skills directory or publishing a repo of skill definitions.

## Memory

Memory is agent-facing persistent knowledge that lives under `.docmaint/memory/`.

Each memory store is just a YAML file named by convention, for example:

```text
.docmaint/memory/subsystems.yaml
```

`docmaint` does not interpret or validate the contents. Its job is:

- create the `.docmaint/memory/` directory during `init`
- include requested memory files in prompts
- leave the structure of each memory file to the skill or mixin instructions

Skills and mixins reference memory stores by name in frontmatter:

```yaml
memory:
  - subsystems
```

That causes the contents of `.docmaint/memory/subsystems.yaml` to be included in the assembled prompt. If the file is empty or missing, the prompt says so.

Memory is different from `.docmaint/state.yaml`:

- `state.yaml` is docmaint's internal bookkeeping
- memory files are shared working knowledge for the agent across runs

## Mixins

Mixins are composable instruction blocks that skills can include.

Each mixin lives in `.docmaint/mixins/<mixin-name>/MIXIN.md` and uses the same basic shape as a skill: YAML frontmatter followed by markdown instructions.

Example:

```yaml
---
name: subsystem-discovery
description: Discover and record subsystems encountered during documentation work.
memory:
  - subsystems
---

# Purpose

Track subsystems encountered during the primary task.
```

Mixin fields:

- `name` — Identifier for the mixin.
- `description` — One-line description shown by `docmaint ls`.
- `memory` — Optional memory stores the mixin reads or updates.

Skills opt into mixins with:

```yaml
includes:
  - subsystem-discovery
```

When `docmaint` builds a prompt for that skill, it:

1. Loads the requested mixins.
2. Collects memory from both the skill and included mixins.
3. Includes each memory file once.
4. Appends mixin bodies after the skill body as additional behavior.

### Skill resolution during `update`

When `update` runs:

1. Compute changed files per repo since last run.
2. For each skill, check if any changed files match the skill's `file_patterns`.
3. Collect the set of relevant skills.
4. For each relevant skill, invoke the agent with: skill instructions + changed files + existing target doc + relevant source context.

If `--skill` is specified, skip the matching and just run that skill.

---

## Agent invocation

### How docmaint calls the agent

For each skill execution, docmaint assembles a prompt and shells out:

```
claude -p "<assembled prompt>" --allowedTools Read Edit Write \
  --max-turns 10
```

(Or the equivalent for Codex CLI / other backends.)

The assembled prompt includes:

1. **Docs constraint.** A small fixed wrapper that tells the agent which docs directory it must write under.
2. **Memory contents.** Any memory files requested by the skill or its mixins.
3. **The skill body.** The full `SKILL.md` body, with prompt variables like `{repo_name}` or `{changed_files}` resolved when available.
4. **Mixin bodies.** Any included mixin instructions, appended as secondary behavior and rendered through the same variable substitution path.
5. **Existing doc and source context.** The agent still reads the current docs and relevant source files from the working tree while it does the task.

### What the agent does

The agent reads the code, reads the existing docs, follows the skill instructions, and writes/patches the target markdown file(s). It operates in the repo's working directory with access to the full codebase.

### What docmaint does NOT do

- Does not parse or validate the agent's output beyond confirming the target files were written.
- Does not run a second LLM pass for verification.
- Does not enforce heading structure programmatically.
- Does not diff the doc output to check for "allowed changes."

If the skill instructions are well-written, the agent produces good docs. If a skill is producing bad results, the user edits the skill.

---

## Multi-repo mode

### Setup

Multi-repo mode is configured by listing repos in `config.yaml`:

```yaml
repos:
  - path: .
    name: api-gateway
  - path: ../auth-service
    name: auth
  - path: ../user-service
    name: users
```

All repos must be locally cloned. Paths are relative to the `.docmaint/` directory location.

### How it works

- Each repo is diffed independently against its last-known commit.
- Per-repo skills (overview, subsystems, patterns) run against each repo that has changes.
- Cross-repo skills (service-interactions) run when any repo has changes that affect service boundaries or APIs.
- All docs land in the configured `docs_dir` in the repo that hosts `.docmaint/`. Each repo gets its own subdirectory or the docs are organized by skill, depending on the skill's `allowed_targets`.

### The hackathon scenario

You join a hackathon with six microservice repos you've never seen:

```bash
mkdir hackathon-docs && cd hackathon-docs
git init

docmaint init --repos ../svc-auth,../svc-gateway,../svc-users,../svc-billing,../svc-notifications,../svc-search
```

This:

1. Creates `.docmaint/config.yaml` listing all six repos.
2. Copies default skills into `.docmaint/skills/`.
3. Copies default mixins into `.docmaint/mixins/` and creates `.docmaint/memory/`.
4. Runs each skill against each repo.
5. Produces a `docs/` folder with overviews, subsystem docs, patterns, and a service interaction map.
6. Records each repo's current commit in `state.yaml`.

You now have a navigable set of docs explaining six repos you've never read. As the hackathon progresses:

```bash
docmaint update
```

Picks up changes across all six repos and patches the relevant docs.

---

## Implementation notes

### Language and packaging

TBD. Likely candidates: TypeScript (npm), Go (single binary), or Python. Should be installable with one command and have minimal dependencies.

### Agent CLI abstraction

The agent invocation should be behind a thin interface so that supporting a new agent CLI (or a direct API backend later) is straightforward. For v1, this is probably just a function that takes a prompt string and returns the exit code, with the agent operating directly on the filesystem.

### Skill distribution

For v1, skills are just files. "Installing" a community skill means copying a directory. No registry, no package manager. If someone publishes a "Rails monolith skill pack," you clone it into `.docmaint/skills/`.

### Git integration

docmaint needs to:

- Run `git rev-parse HEAD` to get current commit.
- Run `git diff <commit>..HEAD --name-only` to get changed files.
- Optionally run `git diff <commit>..HEAD` to get the full diff for passing to the agent.

That's the full extent of git integration. No commits, no branches, no PRs. The user handles version control of the generated docs however they want.

### What's explicitly out of scope for v1

- Verification / validation of agent output
- Budget / token limiting beyond what the agent CLI provides natively
- Task queues or work-order scheduling
- Persistent memory / learned facts
- Staleness detection or proactive audits
- CI/CD integration (works fine, just not built-in)
- Plan files or artifact trails
- Skill schema files (input/output schemas)
- Skill marketplace or registry
- Native LLM provider backend (API key mode)
- Interactive mode / TUI

---

## Success criteria

The tool is working when:

1. `docmaint init` on a repo you've never seen produces docs good enough to orient you.
2. `docmaint update` after a week of changes produces targeted, useful patches — not a full rewrite.
3. A developer can read, understand, and edit a skill file in under two minutes.
4. The whole system is explainable in one paragraph: "It reads your code, follows a skill's instructions, shells out to Claude Code to write the docs, and remembers where it left off."
