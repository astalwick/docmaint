# docmaint — Implementation Plan

Goal: get from zero code to `docmaint init` producing docs for a repo using Claude Code.

---

## Code philosophy

This codebase should be simple enough that someone can read any file and immediately understand what it does. Write code like you're writing for a friend who will maintain it after you.

- **No abstractions until the third use.** Don't create a helper, util, or base class until you've written the same thing three times. Three similar lines are better than a premature abstraction.
- **No defensive coding against impossible states.** If config was just loaded from disk successfully, don't null-check it on the next line. Trust the code you just wrote.
- **No enterprise patterns.** No dependency injection, no factory functions, no service layers, no "manager" classes. A function that does a thing is fine.
- **Flat over nested.** A file with five exported functions beats a class hierarchy. A switch statement beats a strategy pattern.
- **Short files.** If a file is getting long, split it by domain, not by architectural layer. `config.ts` and `skills.ts` — not `services/ConfigService.ts` and `repositories/ConfigRepository.ts`.
- **Obvious names.** `loadConfig`, `invokeAgent`, `listSkills`. Not `ConfigurationManager.getInstance().resolve()`.
- **Dependencies are fine if they earn their keep.** Don't reimplement yaml parsing or CLI arg handling. But don't pull in a library for something a ten-line function handles.
- **No speculative generality.** Don't build for hypothetical future requirements. When multi-repo arrives, we'll adapt the code then. The only concession is keeping data shapes extensible (e.g. `repos` is an array even in single-repo mode).

The aspiration: someone reads `src/commands/init.ts` and thinks "oh, that's all it does?" Yes. That's all it does.

---

## Phase 0: Project skeleton

The CLI starts and prints help. Nothing else.

### What gets built

```
docmaint/
  src/
    cli.ts              # entry point, commander setup
    commands/           # one file per command
      init.ts           # stub that prints "not yet implemented"
  package.json
  tsconfig.json
  .gitignore
```

### Details

- `npm init`, install typescript, commander, tsx (dev)
- `tsconfig.json`: ESM, Node 20+, strict mode, outDir `dist/`
- `package.json` bin entry: `"docmaint": "./dist/cli.js"`
- `npm run build` compiles, `npm link` makes `docmaint` available
- `npm run dev` runs via `tsx` for fast iteration

### Verify

```bash
npm run build && npm link
docmaint --help        # shows help with "init" listed
docmaint init          # prints "not yet implemented"
```

---

## Phase 1: Jest setup

Tests run. One trivial test to prove the harness works.

### What gets built

```
jest.config.ts
src/
  cli.test.ts           # test that cli module loads without error
```

### Details

- Install jest, ts-jest, @types/jest
- `jest.config.ts` using ts-jest with ESM
- `npm test` runs jest
- One test: import cli module, assert it exports something

### Verify

```bash
npm test               # 1 test passes
```

---

## Phase 2: Config and `.docmaint/` scaffolding

`docmaint init` creates the `.docmaint/` directory with a default config.

### What gets built

```
src/
  config.ts             # load/create config
  commands/
    init.ts             # updated: creates .docmaint/ and config.yaml
```

### Details

- Define the config shape as a TypeScript type:
  ```ts
  type Config = {
    agent: string          // "claude"
    docs_dir: string       // "dmdocs/"
    repos: { path: string; name?: string }[]
  }
  ```
- `loadConfig()`: read `.docmaint/config.yaml` if it exists, return parsed config
- `createDefaultConfig()`: write a default config.yaml (agent: claude, docs_dir: dmdocs/, repos: [{ path: "." }])
- `init` command: if no `.docmaint/` exists, create it and write default config. If it already exists, load it and continue.
- Use a small yaml library (js-yaml)

### Tests

- `config.test.ts`: createDefaultConfig writes valid yaml, loadConfig round-trips correctly, loadConfig returns defaults when file missing

### Verify

```bash
docmaint init          # creates .docmaint/config.yaml
cat .docmaint/config.yaml  # shows sensible defaults
docmaint init          # runs again without error (idempotent)
```

---

## Phase 3: Built-in skill loading

`docmaint init` copies the default "everything" skill into `.docmaint/skills/` and `docmaint ls` shows it.

### What gets built

```
src/
  skills.ts             # load/copy skills
  commands/
    ls.ts               # list available skills
skills/                 # built-in skill source (ships with package)
  everything/
    SKILL.md
```

### Details

- Built-in skills live in `skills/` at the package root. They are copied into `.docmaint/skills/` on first `init`.
- If `.docmaint/skills/` already has a skill with the same name, don't overwrite (user may have customized it).
- `loadSkill(name)`: read and parse SKILL.md — split frontmatter (yaml) from body (markdown).
- `listSkills()`: scan `.docmaint/skills/*/SKILL.md`, return names + descriptions from frontmatter.
- `ls` command: print skill names and descriptions.
- Write the "everything" skill SKILL.md:

  **Frontmatter:**
  ```yaml
  name: everything
  description: Comprehensive documentation for the entire repository.
  allowed_targets:
    - "dmdocs/**/*.md"
  output_mode: create
  ```

  **Body:** Instructions that tell the agent to produce a set of docs covering:
  - Repository overview and purpose (what is this, what does it do, how do you get started)
  - Architecture and major subsystems (how is the code organized, what are the main components)
  - Key patterns and conventions (what idioms/patterns show up repeatedly)
  - Important data/control flows (how does a request/event move through the system)
  - External dependencies and integrations
  - Anything else a new developer would need to be productive

  The skill should instruct the agent to create multiple files under `dmdocs/` with a structure it determines is appropriate for the repo, and to produce a top-level `dmdocs/index.md` that links to everything.

### Tests

- `skills.test.ts`: loadSkill parses frontmatter and body correctly, listSkills finds skills in a directory, built-in skill copies without overwriting existing

### Verify

```bash
docmaint init          # creates .docmaint/skills/everything/SKILL.md
docmaint ls            # prints: everything    Comprehensive documentation...
cat .docmaint/skills/everything/SKILL.md  # readable skill file
```

---

## Phase 4: Agent invocation

`docmaint init` actually shells out to Claude Code and produces documentation.

### What gets built

```
src/
  agent.ts              # agent CLI abstraction
  commands/
    init.ts             # updated: assembles prompt, invokes agent
```

### Details

- `agent.ts` exports a function:
  ```ts
  function invokeAgent(opts: {
    prompt: string
    workingDir: string
    agent: string        // "claude" for now
  }): Promise<{ exitCode: number }>
  ```
- Implementation: spawn `claude` with `-p` flag, pass the assembled prompt, `--allowedTools` for Read/Edit/Write/Glob/Grep, inherit stdio so the user sees progress.
- Prompt assembly in `init.ts`:
  1. System context: "You are documenting the repository at <path>. Write documentation files under <docs_dir>/."
  2. Skill body: the full markdown body from SKILL.md
  3. Constraints from frontmatter: allowed targets, output mode
  4. Instruction to create `<docs_dir>/index.md` linking to all generated docs
- `init` runs the agent for each skill (just "everything" for now). One skill = one agent invocation.
- The agent operates in the repo's working directory with full read access.

### Tests

- `agent.test.ts`: test prompt assembly (unit test, no actual agent call). Test that the spawn command is constructed correctly (mock child_process.spawn).

### Verify

```bash
docmaint init          # Claude Code runs, reads the repo, writes docs
ls dmdocs/             # documentation files exist
cat dmdocs/index.md    # links to generated docs
```

This is the milestone: the basic documenting loop works.

---

## Phase 5: State tracking

`docmaint init` records what it did. `docmaint status` shows the current state.

### What gets built

```
src/
  state.ts              # read/write state.yaml
  git.ts                # git helpers (current commit, diff)
  commands/
    status.ts           # show current state
```

### Details

- `git.ts`:
  - `getCurrentCommit(repoPath)`: run `git rev-parse HEAD`, return hash
  - (Other git helpers like `getChangedFiles` will be added when `update` is built)
- `state.ts`:
  - State shape:
    ```ts
    type State = {
      last_run: {
        timestamp: string
        repos: Record<string, { commit: string }>
        skills_run: string[]
      }
    }
    ```
  - `writeState(state)`: write `.docmaint/state.yaml`
  - `loadState()`: read and parse, return null if missing
- `init` command: after agent finishes, write state with current commit and timestamp.
- `status` command:
  - Load state, show last run info
  - Show current HEAD vs last-run commit
  - Show how many commits ahead

### Tests

- `state.test.ts`: writeState/loadState round-trip, loadState returns null for missing file
- `git.test.ts`: getCurrentCommit returns a hash string (integration test against this repo)

### Verify

```bash
docmaint init          # runs, writes state
cat .docmaint/state.yaml  # shows commit, timestamp, skills_run
docmaint status        # shows last run info, current HEAD
# make a commit
docmaint status        # shows "1 commit ahead"
```

---

## What's deferred

Everything else from the spec is deferred beyond this plan:

- `update` command (needs diff-based skill matching)
- `diff` command
- `--repos` flag / multi-repo mode
- `--skill` flag for selective runs
- `--dry-run`
- Multiple skills (architecture-overview, subsystem-deep-dive, etc.)
- Skill `file_patterns` matching
- Custom docs_dir via CLI flag
- Codex / other agent backends

These are all straightforward to add on top of what this plan builds. The important structural decisions (config shape, skill format, agent abstraction, state tracking, repo-as-array even in single-repo mode) are made here so those features slot in without refactoring.
