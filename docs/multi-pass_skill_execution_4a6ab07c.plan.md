---
name: Multi-Pass Skill Execution
overview: Add multi-pass skill execution to docmaint. A skill may declare `after` skills that run as fresh agent invocations with cold context. The runtime primitive is `runPass()`, which wraps agent invocation with docs-directory snapshotting to return touched files. A built-in `review` skill ships as the first consumer.
todos:
  - id: loosen-schema
    content: Make allowed_targets and output_mode optional in SkillFrontmatter
    status: pending
  - id: run-pass
    content: Implement snapshotDocsDir, diffSnapshots, and runPass in src/agent.ts (or new src/pass.ts)
    status: pending
  - id: refactor-commands
    content: Refactor init.ts and update.ts to use runPass() instead of direct invokeAgent() calls
    status: pending
  - id: after-frontmatter
    content: Add after and after_only fields to SkillFrontmatter, filter after_only from default runs
    status: pending
  - id: post-pass-prompt
    content: Implement buildPostPassPrompt with template variable resolution in agent.ts
    status: pending
  - id: wire-after
    content: Wire after-skill execution into init and update command loops
    status: pending
  - id: review-skill
    content: 'Create built-in skills/review/SKILL.md with after_only: true'
    status: pending
  - id: update-builtins
    content: 'Add after: [review] to architecture-overview and subsystem-deep-dive'
    status: pending
  - id: ls-output
    content: Update ls command to show after and after_only in skill listing
    status: pending
  - id: tests
    content: Tests for schema changes, runPass, after filtering, buildPostPassPrompt, integration
    status: pending
  - id: docs
    content: Update spec.md and skills-and-mixins.md with after/after_only and multi-pass docs
    status: pending
isProject: false
---

# Multi-Pass Skill Execution

## Approach

Same pattern as mixins/memory: build a small general capability (`after` on skills, `runPass()` boundary), then ship `review` as the first consumer. No review-specific machinery in application code.

A reviewer is a skill. The new thing is the relationship between skills (`after`), not a third artifact type. "Pass" is a runtime term for one invocation of a skill, not a file type.

## Phase 1: Loosen skill schema and extract `runPass()`

Two pre-requisites that are independently useful. The schema change lets helper skills exist without forced `allowed_targets`. `runPass()` gives file-change tracking to every skill invocation.

### 1a: Make `allowed_targets` and `output_mode` optional

In [src/skills.ts](src/skills.ts), change `SkillFrontmatter`:

```ts
export type SkillFrontmatter = {
  name: string;
  description: string;
  allowed_targets?: string[];
  output_mode?: string;
  scope?: 'repo' | 'cross_repo';
  file_patterns?: string[];
  memory?: string[];
  includes?: string[];
};
```

No loading or validation changes needed — `loadSkill` already only checks `name` and `description`. Existing skills keep their fields; new skills can omit them.

Update tests in [src/skills.test.ts](src/skills.test.ts) — the `makeSkill` helper and some test cases hardcode `allowed_targets: []` and `output_mode: "create"`. These should still work, but add one test confirming a skill loads cleanly with only `name` and `description`.

### 1b: `runPass()` boundary

New function in [src/agent.ts](src/agent.ts) (or a new `src/pass.ts` if agent.ts gets long — use judgment at implementation time).

Three pieces:

`**snapshotDocsDir(dir: string): Map<string, string>**` — walk `dir` recursively, return a map of relative path to file content. Only reads `.md` files (the docs directory is small markdown). Returns empty map if directory doesn't exist yet.

`**diffSnapshots(before: Map<string, string>, after: Map<string, string>): string[]**` — return paths that are new or changed (content differs). Does not report deletions (not needed for post-pass context).

`**runPass(opts: RunPassOpts): Promise<{ exitCode: number; touchedFiles: string[] }>**` where:

```ts
type RunPassOpts = {
  prompt: string;
  workingDir: string;
  agent: string;
  docsDir: string; // absolute path to snapshot
};
```

Implementation: snapshot `docsDir` before, call `invokeAgent`, snapshot after, diff, return result.

### 1c: Refactor init and update to use `runPass()`

Replace direct `invokeAgent()` calls with `runPass()` in both [src/commands/init.ts](src/commands/init.ts) (lines 92-97) and [src/commands/update.ts](src/commands/update.ts) (lines 143-148). The `touchedFiles` return value is ignored for now — these commands just use `exitCode` as they do today. The touched-files tracking is infrastructure for Phase 2.

For repo skills, `docsDir` is the resolved `repoDocsDir`. For cross-repo skills, it's the top-level `docsDir`. Both are already computed in the existing command code.

### Tests

- `snapshotDocsDir`: returns file map, handles missing directory, ignores non-md files.
- `diffSnapshots`: detects new files, detects changed files, ignores unchanged files.
- `runPass`: returns touched files after agent invocation (can test with a mock that writes a file to a temp docsDir).

---

## Phase 2: `after` field and post-pass execution

The new skill relationship and prompt builder.

### 2a: Add `after` and `after_only` to skill frontmatter

In [src/skills.ts](src/skills.ts), extend `SkillFrontmatter`:

```ts
after?: string[];
after_only?: boolean;
```

`after` names skills to run as post-passes after the primary skill completes. `after_only` marks a skill that should not appear in the default run list during init/update but can still be targeted via `--skill`.

### 2b: Filter `after_only` skills from default runs

In both [src/commands/init.ts](src/commands/init.ts) and [src/commands/update.ts](src/commands/update.ts), after loading all skills, filter out `after_only: true` skills from the default list. The `--skill` override path should NOT filter them — if someone says `--skill review`, it runs.

In `init.ts`, this means the `repoSkills` and `crossRepoSkills` lists exclude `after_only` skills:

```ts
const runnableSkills = skills.filter((s) => !s.frontmatter.after_only);
const repoSkills = runnableSkills.filter(...);
const crossRepoSkills = runnableSkills.filter(...);
```

But the full `allSkills` list (used for `after` resolution) keeps them.

### 2c: Post-pass prompt builder with template variables

New function in [src/agent.ts](src/agent.ts):

`**buildPostPassPrompt(root, afterSkill, context, docsDir)**` where `context` carries the template variable values:

```ts
type PostPassContext = {
  previousSkillName: string;
  previousSkillDescription: string;
  previousSkillPrompt: string; // the full assembled prompt from the primary pass
  touchedFiles: string[];
  docsDir: string;
};
```

The function:

1. Runs `buildSkillInstructions(root, afterSkill)` to get the after-skill body (plus any mixins/memory it declares).
2. Resolves template variables in the result. The variable set:

- `{previous_skill_name}` — the parent skill's name
- `{previous_skill_description}` — the parent skill's description
- `{previous_skill_prompt}` — the full assembled prompt from the primary pass
- `{touched_files}` — file list, one per line
- `{docs_dir}` — the docs directory path

1. Adds minimal generic framing: "Documentation lives under {docsDir}. All files must be written under {docsDir}."

That's it. No review-specific language in code. The after-skill's body controls its own framing entirely via the variables it chooses to reference. A review skill might say:

```markdown
The previous skill was given these instructions:

{previous_skill_prompt}

The following documentation files were created or modified:

{touched_files}

Your job is to review whether the output achieves what was asked for...
```

A different after-skill like `cross-link` uses the same variables differently:

```markdown
The following files were just generated under {docs_dir}:

{touched_files}

Add relative markdown links between these files where one references
concepts covered in another...
```

Variable resolution is simple string replacement — no template engine, no escaping, no conditionals. Variables that aren't referenced by the skill body are simply not included in the prompt.

### 2d: Wire `after` execution into init and update

After running a primary skill via `runPass()`, if the skill declares `after` and the primary pass succeeded (exitCode 0) and produced touched files:

1. Load each named after-skill from `allSkills`.
2. Build a post-pass prompt via `buildPostPassPrompt`.
3. Run via `runPass()`.
4. If the post-pass fails, treat the whole skill as failed.

In both init and update, this is a small addition to the existing per-skill loop body. The primary prompt is kept around so it can be passed as `{previous_skill_prompt}` context. Pseudo-code:

```ts
const prompt = buildPrompt(root, skill, repoName, repoPath, repoDocsDir);
const result = await runPass({ prompt, workingDir, agent, docsDir: resolvedDocsDir });

if (result.exitCode !== 0) {
  // handle failure as today
} else if (skill.frontmatter.after && result.touchedFiles.length > 0) {
  for (const afterName of skill.frontmatter.after) {
    const afterSkill = allSkills.find((s) => s.frontmatter.name === afterName);
    if (!afterSkill) {
      console.error(`Unknown after-skill: ${afterName}`);
      continue;
    }
    console.log(`  Post-pass: ${afterName}`);
    const postPrompt = buildPostPassPrompt(root, afterSkill, {
      previousSkillName: skill.frontmatter.name,
      previousSkillDescription: skill.frontmatter.description,
      previousSkillPrompt: prompt,
      touchedFiles: result.touchedFiles,
      docsDir: resolvedDocsDir,
    });
    const postResult = await runPass({
      prompt: postPrompt,
      workingDir,
      agent,
      docsDir: resolvedDocsDir,
    });
    if (postResult.exitCode !== 0) {
      console.error(`Post-pass ${afterName} failed`);
      // mark skill as failed
    }
  }
}
```

### Tests

- `after` and `after_only` parse from frontmatter.
- `after_only` skills are excluded from default skill list but included when targeted via name filter.
- `buildPostPassPrompt` resolves template variables: `{previous_skill_name}`, `{previous_skill_prompt}`, `{touched_files}`, `{docs_dir}` all appear in output when the skill body references them. Unreferenced variables do not appear.
- Integration: a skill with `after: [review]` runs the reviewer as a post-pass when the primary pass produces touched files. Skips post-pass when primary pass touches no files.

---

## Phase 3: Built-in review skill

The first consumer. Mostly a SKILL.md file — no code changes.

### 3a: Create `skills/review/SKILL.md`

```yaml
---
name: review
description: Review and refine generated documentation for accuracy and clarity.
after_only: true
---
```

The body uses template variables to pull in context from the primary pass, then defines the review behavior. Something like:

```markdown
The previous skill ("{previous_skill_name}") was given these instructions:

{previous_skill_prompt}

The following documentation files were created or modified under {docs_dir}:

{touched_files}

# Your task

Review whether the generated documentation achieves what was asked for.

For each file listed above:
- Accuracy: do claims match the actual source code? Read source files to verify.
- Completeness: are important aspects missing given what the code actually does?
- Clarity: would a new team member understand this on first read?
- Consistency: does this align with other docs in the same directory?

Make direct improvements. Do not add review markers, TODO comments, or meta-commentary.

If the docs are already good, do not make changes for the sake of changing.
```

The key: the skill body controls all framing. docmaint just resolves the `{variables}` and adds the generic docs-dir constraint.

### 3b: Update built-in skills to opt in

Add `after: [review]` to the frontmatter of built-in skills that benefit from review. Start with `architecture-overview` and `subsystem-deep-dive` — these are the most complex outputs and benefit most from a second look. Leave simpler skills like `repo-summary` without it initially.

### 3c: `docmaint ls` output

Update [src/commands/ls.ts](src/commands/ls.ts) to indicate `after_only` skills in the listing. Something like:

```
Skills:
  architecture-overview     High-level architecture overview (after: review)
  subsystem-deep-dive       Deep dive into subsystems (after: review)
  repo-summary              Quick TL;DR and onboarding summary
  review                    Review and refine documentation [after-only]
```

The exact format is flexible — the point is that users can see which skills have post-passes and which skills are after-only.

### Tests

- The built-in review skill loads with `after_only: true` and no `allowed_targets`.
- `copyBuiltinSkills` copies the review skill alongside others.

---

## Explicitly deferred

- **Looping / max_iterations.** A single review pass gets most of the value. If it proves too weak, add iteration later. Per AGENTS.md: no speculative generality.
- **Recursive after chains.** A post-pass skill could theoretically declare its own `after`, but we don't follow the chain. First cut: one level only.
- `**allowed_targets` enforcement. `allowed_targets` stays optional metadata. It is not used for change detection or write restriction.
- `**output_mode` enforcement. Same — stays metadata, not enforced at runtime.
- **Cross-repo post-passes.** The `after` mechanism works for cross-repo skills too (same code path), but we don't ship a cross-repo-specific reviewer. Defer until needed.
- **Review-specific CLI flags.** No `--no-review` or `--review-only`. Users who want to skip post-passes can edit the skill frontmatter or use `--skill` to target specific skills.

---

## Spec and docs updates

- Update [docs/spec.md](docs/spec.md): add `after` and `after_only` to the skill frontmatter section, describe multi-pass execution in the agent invocation section, add `review` to the built-in skills list.
- Update [docs/skills-and-mixins.md](docs/skills-and-mixins.md): add a section on post-pass skills and the `after` relationship.
