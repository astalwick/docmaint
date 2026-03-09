---
name: Cross-Repo First-Class Support
overview: Add a generic cross-repo skill scope, implement `service-interactions` as the first consumer, and add `--repos` and `--skill` operator controls to `update` and `diff`.
todos:
  - id: scope-field
    content: Add optional `scope` field to `SkillFrontmatter` in `src/skills.ts`
    status: pending
  - id: cross-repo-prompts
    content: Add `buildCrossRepoPrompt` and `buildCrossRepoUpdatePrompt` to `src/agent.ts`
    status: pending
  - id: init-cross-repo
    content: Update `src/commands/init.ts` to run cross_repo skills after per-repo pass
    status: pending
  - id: update-cross-repo
    content: Update `src/commands/update.ts` to run cross_repo skills after per-repo pass
    status: pending
  - id: service-interactions-skill
    content: Create `skills/service-interactions/SKILL.md` as the first cross_repo built-in
    status: pending
  - id: repos-flag
    content: Add `--repos` flag to `update` and `diff` commands
    status: pending
  - id: diff-skill-flag
    content: Add `--skill` flag to `diff` command with cross-repo awareness
    status: pending
  - id: tests
    content: Add tests for scope parsing, cross-repo prompts, --repos filtering, --skill filtering
    status: pending
isProject: false
---

# Cross-Repo First-Class Support

## Approach

Follow the same pattern as mixins/memory: build a small general capability (`scope` on skills), then make `service-interactions` the first consumer. No cross-repo-specific machinery in application code.

## Phase 1: `scope` field on skills

Add an optional `scope` field to `SkillFrontmatter` in [src/skills.ts](src/skills.ts):

```ts
scope?: "repo" | "cross_repo";
```

Default is `"repo"` (current behavior). No new types, no enum file, just one optional string field.

This is purely a data change. Existing skills are unaffected because they omit the field and get the default.

## Phase 2: Cross-repo prompt builders

Add two new functions to [src/agent.ts](src/agent.ts):

- `buildCrossRepoPrompt(root, skill, repos, docsDir)` -- for `init`
- `buildCrossRepoUpdatePrompt(root, skill, repos, docsDir, changedFilesByRepo)` -- for `update`

Where `repos` is the array of `{ name, path }` objects and `changedFilesByRepo` is a record keyed by repo name.

The init prompt should look like:

```
You are documenting interactions across multiple repositories. Write documentation under ${docsDir}.

Repositories in scope:
  - ${repoName} at ${repoPath}
  - ...

[skill instructions via buildSkillInstructions -- same as today]

All files must be written under ${docsDir}.
```

The update prompt adds changed files grouped by repo:

```
You are updating cross-repository documentation. Documentation lives under ${docsDir}.

Repositories in scope:
  - ${repoName} at ${repoPath}
    Changed files:
      - file1
      - file2
  - ...

Update the existing docs to reflect these changes. Do not rewrite from scratch.

[skill instructions]

All files must be written under ${docsDir}.
```

These reuse the existing `buildSkillInstructions` helper for memory/mixin composition. The only new part is the multi-repo context header. Working directory for cross-repo skills is always `root`.

## Phase 3: Wire cross-repo execution into init and update

The key structural change. Both [src/commands/init.ts](src/commands/init.ts) and [src/commands/update.ts](src/commands/update.ts) currently loop over repos and run all skills per repo. After this phase, each command becomes a two-pass structure:

**init:**

1. Split loaded skills into `repoSkills` and `crossRepoSkills` based on `scope`.
2. Run `repoSkills` per repo (existing loop, unchanged).
3. After the per-repo loop, run `crossRepoSkills` once from root, using `buildCrossRepoPrompt` with all repos.

**update:**

1. Split skills by scope.
2. Run `repoSkills` per repo with file_patterns matching (existing loop, unchanged).
3. After the per-repo loop, collect all changed files across all repos. Match `crossRepoSkills` against the union of changed files. Run matched cross-repo skills once using `buildCrossRepoUpdatePrompt`.

The cross-repo pass writes to the top-level `docsDir`, not a per-repo subdir. This is the natural home for system-level docs like `interactions.md`.

The `--skill` flag works the same way for both scopes -- if you name a cross-repo skill, it runs in the cross-repo pass; if you name a repo skill, it runs per-repo. No special handling needed.

## Phase 4: `service-interactions` built-in skill

Create [skills/service-interactions/SKILL.md](skills/service-interactions/SKILL.md).

Frontmatter:

```yaml
---
name: service-interactions
description: Document how services communicate across repositories.
allowed_targets:
  - 'dmdocs/interactions.md'
output_mode: patch_or_create
scope: cross_repo
file_patterns:
  - 'src/routes/**'
  - 'src/api/**'
  - 'src/clients/**'
  - 'services/**'
  - '*.proto'
  - '*.graphql'
  - 'openapi/**'
---
```

The body should instruct the agent to produce a single `interactions.md` covering:

- which repos/services communicate and how
- API contracts, event flows, shared data
- important cross-service request flows
- failure boundaries and coordination points

On update, the agent patches affected sections rather than rewriting the whole doc.

This skill is just another built-in SKILL.md. It is not special-cased in code. It happens to be the first skill with `scope: cross_repo`.

## Phase 5: `update --repos` and `diff --repos`

Add `--repos <paths>` option to both [src/commands/update.ts](src/commands/update.ts) and [src/commands/diff.ts](src/commands/diff.ts).

Behavior: parse comma-separated paths, resolve against root, filter `config.repos` to only matching entries. Apply the filter early, before any diffing or skill matching. Both per-repo and cross-repo passes only see the filtered repo set.

This is simple enough to implement inline in each command. No shared "repo filter" abstraction needed yet.

## Phase 6: `diff --skill`

Add `-s, --skill <name...>` option to [src/commands/diff.ts](src/commands/diff.ts).

Behavior: filter the loaded skill list to only the named skills before doing match analysis. Same pattern already used in `init` and `update`.

Also make `diff` aware of cross-repo skills: after the per-repo section, show which cross-repo skills would match the union of changed files.

## Tests

Following [TESTS.md](TESTS.md) -- test behavior, not wiring.

- [src/skills.test.ts](src/skills.test.ts): `scope` field parses from frontmatter, defaults to `"repo"` when omitted.
- [src/agent.test.ts](src/agent.test.ts): `buildCrossRepoPrompt` includes all repo names/paths and skill instructions. `buildCrossRepoUpdatePrompt` includes changed files grouped by repo.
- [src/commands/update.test.ts](src/commands/update.test.ts): `--repos` filters to named repos.
- [src/commands/diff.test.ts](src/commands/diff.test.ts): `--skill` filters output to named skills.

Do not test: agent output quality from the service-interactions skill, exact progress log strings, or that commander registered flags correctly.
