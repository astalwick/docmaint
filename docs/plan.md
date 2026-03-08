# docmaint — Plan: Core Functionality

Goal: get from "init works" to a self-maintaining documentation loop with focused skills and multi-repo support.

## Code philosophy

Same as before. Read `AGENTS.md`. Keep it simple, keep it flat, don't over-engineer.

---

## Phase 1: `update` command

The self-maintaining loop. Without this, docmaint is a one-shot doc generator.

### What gets built

```
src/
  git.ts                # add getChangedFiles(repoPath, sinceCommit)
  agent.ts              # add buildUpdatePrompt (includes diff context)
  commands/
    update.ts           # the update command
```

### Details

- `git.ts` gets `getChangedFiles(repoPath, sinceCommit)`: runs `git diff <commit>..HEAD --name-only`, returns string array.
- `agent.ts` gets `buildUpdatePrompt(skillBody, docsDir, changedFiles)`: like `buildPrompt` but includes "here are the files that changed since the last documentation run" and the changed file list. Tells the agent to update existing docs, not rewrite from scratch.
- `update` command:
  1. Load config and state.
  2. If no state, print "no previous run, use `docmaint init`" and exit.
  3. For each repo, get changed files since the last-run commit.
  4. If nothing changed, say so and skip.
  5. Run all skills (for now — `file_patterns` matching comes in Phase 2).
  6. Update state with new commit.
- Register in `cli.ts`.

For now, with only the "everything" skill and no `file_patterns`, every update runs every skill. That's fine — the agent gets the changed file list and scopes its own work. The skill instructions already say to update rather than rewrite.

### Tests

- `git.test.ts`: `getChangedFiles` returns an array of file paths (integration test: make a temp repo, commit a file, commit another, diff between them).
- `agent.test.ts`: `buildUpdatePrompt` includes changed files in output.

### Verify

```bash
docmaint init           # generate initial docs
# ... make some code changes, commit ...
docmaint update         # updates docs based on what changed
docmaint status         # shows 0 commits ahead
```

---

## Phase 2: Focused skills with `file_patterns`

Break "everything" into real skills. Add `file_patterns` so `update` only runs skills relevant to what changed.

### What gets built

```
skills/
  repo-summary/SKILL.md
  architecture-overview/SKILL.md
  shared-patterns/SKILL.md
src/
  skills.ts             # add matchSkills(skills, changedFiles)
  commands/
    update.ts           # use matchSkills instead of running everything
```

### Details

- Write three focused skills with `file_patterns` in frontmatter:
  - `repo-summary` — overview and onboarding. `file_patterns: ["*"]` (always relevant).
  - `architecture-overview` — major subsystems, boundaries, flows. `file_patterns: ["src/**", "lib/**", "services/**", "*.proto", "*.graphql"]`.
  - `shared-patterns` — recurring conventions. `file_patterns: ["src/**", "lib/**"]`.
- Keep `everything` as-is — it's still useful as a quick "just document the whole thing" option.
- Add `file_patterns` to `SkillFrontmatter` type (optional field).
- `matchSkills(skills, changedFiles)`: for each skill, if `file_patterns` is set, check if any changed file matches any pattern. If `file_patterns` is not set, the skill is always relevant. Use a glob matching library (micromatch or picomatch — they're tiny).
- `update` command uses `matchSkills` to filter which skills to run.
- `init` still runs all skills (it's a full generation pass).
- Update `copyBuiltinSkills` — new skills get copied on next `init`. Existing ones are not overwritten.

### Tests

- `skills.test.ts`: `matchSkills` correctly matches changed files against `file_patterns`. Skills without `file_patterns` always match. Skills with non-matching patterns are excluded.

### Verify

```bash
docmaint init                    # copies new focused skills
docmaint ls                      # shows everything, repo-summary, architecture-overview, shared-patterns
# ... change a .ts file in src/, commit ...
docmaint update                  # runs architecture-overview and shared-patterns, skips everything
docmaint status                  # 0 commits ahead
```

---

## Phase 3: `--skill` flag

Let users choose which skill to run.

### What gets built

```
src/
  commands/
    init.ts             # add --skill flag
    update.ts           # add --skill flag
```

### Details

- Both `init` and `update` get `--skill <name>` option (repeatable via commander's `.option('-s, --skill <name...>')`).
- When specified, only run the named skill(s). Skip `file_patterns` matching for `update` — the user is explicitly asking for it.
- If the skill name doesn't exist, print an error and exit.

### Tests

- Test that skill filtering works: given a list of skills and a filter, only the named skills are returned.

### Verify

```bash
docmaint init --skill repo-summary         # only runs repo-summary
docmaint update --skill architecture-overview  # only runs architecture-overview
docmaint init --skill nonexistent          # prints error
```

---

## Phase 4: Multi-repo support

The hackathon scenario: point docmaint at multiple repos and get docs for all of them.

### What gets built

```
src/
  commands/
    init.ts             # add --repos flag, per-repo orchestration
    update.ts           # per-repo diffing and skill runs
    status.ts           # per-repo status display
```

### Details

- `init` gets `--repos <paths>` flag. Comma-separated paths. When provided:
  - Creates config with those repos listed (each path resolved, name derived from directory name).
  - Runs skills against each repo, with the prompt telling the agent which repo it's documenting and where to put the docs (e.g. `dmdocs/<repo-name>/`).
- `update` already loops over `config.repos` and diffs each independently — this mostly works already. The main change is making the prompt repo-aware so the agent writes docs in the right place.
- `status` already shows per-repo state — may need minor formatting tweaks.
- Prompt assembly needs to be repo-aware: "You are documenting the repository '<name>' at <path>. Write docs under `dmdocs/<name>/`."
- Each repo gets its own subdirectory under `docs_dir` when in multi-repo mode. Single-repo mode (one repo with path `.`) writes directly to `docs_dir` as before.

### Tests

- Test that prompt assembly includes repo name and correct docs subdirectory.
- Test that multi-repo config is created correctly from `--repos` flag.

### Verify

```bash
# Set up two repos side by side
docmaint init --repos ../some-service,../other-service
cat .docmaint/config.yaml   # shows both repos
ls dmdocs/                   # subdirectories for each repo
docmaint status              # shows per-repo commit tracking
```

---

## Phase 5: Streaming progress

Show what the agent is doing instead of sitting silent.

### What gets built

```
src/
  agent.ts              # switch to stream-json, parse events, print progress
```

### Details

- Change `invokeAgent` to use `--output-format stream-json` instead of inheriting stdio.
- Parse the JSON event stream line by line.
- Print a simple progress line for interesting events (tool calls like Read, Write, Edit — showing the file path).
- Print the agent's final text response at the end.
- Keep the same interface: `invokeAgent` still takes the same opts and returns `{ exitCode }`.

This is a contained change — only `agent.ts` changes, nothing else needs to know about it.

### Tests

- Hard to unit test streaming behavior. Manual verification is fine here.

### Verify

```bash
docmaint init --skill repo-summary
# Should show something like:
#   Running skill: repo-summary
#     → Reading src/cli.ts
#     → Reading src/config.ts
#     → Writing dmdocs/overview.md
#   Done.
```

---

## What's deferred

- `diff` command
- `--dry-run` flag
- `--agent` flag (override agent CLI)
- `--docs-dir` flag (override output location)
- `--since` flag (override baseline commit for update)
- `service-interactions` skill (multi-repo cross-cutting skill)
- `subsystem-deep-dive` skill (needs per-subsystem invocation logic)
- `ls --detail` flag
- Richer `status` output (changed file counts, which skills would run)
