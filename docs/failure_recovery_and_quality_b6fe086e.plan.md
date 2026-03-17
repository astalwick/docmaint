---
name: Failure recovery and quality
overview: Track failed skills in state so update retries them, skip cross-repo skills on single-repo setups, add diff reporting to refresh-skills, generate index.md deterministically after all skill runs, and improve skill prompts for better output quality.
todos:
  - id: track-failed-skills
    content: Add skills_failed to State type, record failures in init.ts and update.ts, update state.test.ts and init.test.ts
    status: pending
  - id: retry-failed-skills
    content: Make update.ts retry skills_failed from previous run using init-style prompts, show in status.ts, add update.test.ts test
    status: pending
  - id: skip-cross-repo-single
    content: Guard cross-repo skill execution on config.repos.length > 1 in init.ts and update.ts, add test, remove next.md entry
    status: completed
  - id: refresh-skills-diff
    content: Add diffBuiltinSkills to skills.ts, add --update flag to refresh-skills.ts, add test
    status: pending
  - id: generate-index
    content: Add generateIndex function in pass.ts, call from init.ts and update.ts, remove index.md line from buildPrompt in agent.ts, add test
    status: completed
  - id: skill-prompts
    content: Add output caps and three-questions framing to shared-patterns, add output cap to subsystem-deep-dive
    status: pending
isProject: false
---

# Failure Recovery, Cross-repo Gating, Index Generation, and Skill Quality

## 1. Track failed skills in state

**Problem:** When skills fail (e.g. rate limit), [state.ts](src/state.ts) writes `skills_run` with only succeeded skills, but records no trace of failures. The next `update` has no idea anything was left unfinished.

**Change the `State` type** in [src/state.ts](src/state.ts) to add an optional `skills_failed` field:

```typescript
export type State = {
  last_run: {
    timestamp: string;
    repos: Record<string, { commit: string }>;
    skills_run: string[];
    skills_failed?: string[];
  };
};
```

**Record failures in init** at [src/commands/init.ts L77+](src/commands/init.ts). Currently `skillsSucceeded` is tracked but failed skill names are not. Add a `skillsFailed: string[]` array, push skill names to it on failure (lines 100 and 108), and include it in the `writeState` call at line 144:

```typescript
writeState(root, {
  last_run: {
    timestamp: new Date().toISOString(),
    repos,
    skills_run: skillsSucceeded,
    skills_failed: skillsFailed.length > 0 ? skillsFailed : undefined
  }
});
```

**Same change in update** at [src/commands/update.ts](src/commands/update.ts) -- mirror the `skillsFailed` tracking and include it in the `writeState` call at line 196.

**Update tests:**

- [src/state.test.ts](src/state.test.ts): update `sampleState` to include `skills_failed` and add a round-trip test that verifies it survives serialization (including when absent/undefined).
- [src/commands/init.test.ts](src/commands/init.test.ts): the existing "treats skill as failed when a post-pass fails" test (line 235) should assert `skills_failed: ["arch"]` is written alongside `skills_run: []`.

## 2. Update retries failed skills from previous run

**In [src/commands/update.ts](src/commands/update.ts)**, after loading state (line 36) and loading skills (line 42), check `state.last_run.skills_failed`. If there are failed skills, add them to the set of skills to run for each repo, regardless of file-pattern matching:

```typescript
const failedFromLastRun = state?.last_run.skills_failed ?? [];
if (failedFromLastRun.length > 0) {
  console.log(
    `\nRetrying previously failed skills: ${failedFromLastRun.join(', ')}`
  );
}
```

When building the per-repo skill list (around line 108), union the matched skills with any failed skills from the last run (looked up by name from `allSkills`). Same for cross-repo skills at line 169. Use `buildPrompt` (not `buildUpdatePrompt`) for retried skills since they never ran -- they need the full init-style prompt, not a diff-scoped one.

**In [src/commands/status.ts](src/commands/status.ts)**, display failed skills from state if present (after line 39):

```typescript
if (state.last_run.skills_failed?.length) {
  console.log(
    `Skills failed: ${state.last_run.skills_failed.join(', ')} (will retry on next update)`
  );
}
```

**Test:** Add a test in [src/commands/update.test.ts](src/commands/update.test.ts) that sets `skills_failed: ["skill-a"]` in mock state, provides no changed files (so no skills would match by diff), and verifies `runPassMock` is still called for `skill-a` using the init-style `buildPromptMock` (not `buildUpdatePromptMock`).

## 3. Skip cross-repo skills for single-repo setups

**In [src/commands/init.ts](src/commands/init.ts)**, wrap the cross-repo block (line 113) with a repo count check:

```typescript
if (crossRepoSkills.length > 0 && config.repos.length > 1) {
```

**In [src/commands/update.ts](src/commands/update.ts)**, same guard around line 171:

```typescript
if (changedFiles.length > 0 && matchedCrossRepoSkills.length > 0 && config.repos.length > 1) {
```

**Update the init test** at line 150 ("runs cross-repo skills once from the root after repo skills") -- this test already uses two repos, so it should still pass. Add a new test: single repo with a cross-repo skill loaded, verify `buildCrossRepoPromptMock` is NOT called.

**Remove the next.md entry** about this (line 9 of [docs/next.md](docs/next.md)) since it will be implemented.

## 4. refresh-skills shows diffs and supports --update

**In [src/skills.ts](src/skills.ts)**, add a new exported function `diffBuiltinSkills(root)` that compares each project-local skill against the built-in version. Returns an array of `{ name, status: "up_to_date" | "differs" | "missing" }`.

```typescript
export function diffBuiltinSkills(
  root: string
): Array<{ name: string; status: 'up_to_date' | 'differs' | 'missing' }> {
  const src = builtinSkillsDir();
  const dest = projectSkillsDir(root);
  // For each built-in skill dir, compare SKILL.md contents
  // "missing" = exists in built-in but not project
  // "differs" = both exist but contents differ
  // "up_to_date" = identical
}
```

**In [src/commands/refresh-skills.ts](src/commands/refresh-skills.ts)**, add an `--update [name]` option. Default behavior (no flags): call `diffBuiltinSkills` and report status of each skill. With `--update`: overwrite the named skill(s) (or all differing ones if no name given) from built-ins.

Output example:

```
architecture-overview: differs from built-in
review: up to date
shared-patterns: up to date
Use --update to overwrite differing skills with built-in versions.
```

**Test:** Add a test in [src/commands/refresh-skills.test.ts](src/commands/refresh-skills.test.ts) that mocks `diffBuiltinSkills` returning a mix of statuses and verifies the right console output.

## 5. Generate index.md deterministically after skill runs

**In [src/agent.ts](src/agent.ts)**, remove the index.md instruction from `buildPrompt` (line 90):

```typescript
// Remove this line:
`Create an index.md in ${docsDir} that links to all other docs you create.`,
```

**Add a new function in [src/pass.ts](src/pass.ts)** that generates a table-of-contents index.md by scanning the docs directory:

```typescript
export function generateIndex(docsDir: string): void {
  // Walk docsDir recursively for .md files (excluding index.md itself)
  // For each file, read the first markdown heading (# ...) as the title
  // Group by subdirectory (patterns/, subsystems/, top-level)
  // Write index.md with links organized by group
}
```

**Call `generateIndex`** at the end of both [src/commands/init.ts](src/commands/init.ts) (before `writeState`, around line 143) and [src/commands/update.ts](src/commands/update.ts) (before `writeState`, around line 195). Pass `path.resolve(root, docsDir)`.

**Test:** Add a test for `generateIndex` in a new or existing test file -- create a temp dir with a few .md files with headings, call `generateIndex`, verify the written index.md contains links to all of them.

## 6. Skill prompt improvements

These are all edits to files under [skills/](skills/).

### shared-patterns

Edit [skills/shared-patterns/SKILL.md](skills/shared-patterns/SKILL.md):

- In "What to produce", add a cap: "Write at most 5 pattern files, focusing on the patterns most distinctive to this codebase. Standard language or framework patterns are not worth a separate doc."
- In "How to write", add the three-questions framing:
  > Each pattern doc should answer three questions: (1) when should a contributor use this pattern, (2) why does this codebase prefer it over the obvious alternative, and (3) what does correct usage look like (with a concrete example to copy). If a pattern cannot answer all three, fold it into another doc or skip it.

### subsystem-deep-dive

Edit [skills/subsystem-deep-dive/SKILL.md](skills/subsystem-deep-dive/SKILL.md):

- In "What to produce", add a cap: "Write at most 4 subsystem docs per run, prioritizing the largest or most complex subsystems. Use the subsystems memory to track which ones still need coverage for future runs."

### repo-summary and architecture-overview

Remove the `index.md` creation responsibility. repo-summary currently doesn't mention index.md explicitly in its skill body, but the wrapper prompt in `buildPrompt` adds it. Once the wrapper line is removed (step 5), these skills just focus on their own output files.

### review

No changes to [skills/review/SKILL.md](skills/review/SKILL.md) -- its current scope (check touched files only) is appropriate.
