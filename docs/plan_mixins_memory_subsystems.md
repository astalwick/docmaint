# Plan: Mixins, Memory, and Subsystem Deep Dive

## Goal

Add two generalized capabilities to docmaint — **memory** and **mixins** — then use them to implement subsystem discovery and the `subsystem-deep-dive` skill. Memory and mixins are user-configurable features at the same level as skills. Subsystem discovery is just one consumer.

## Why this shape

The subsystem-deep-dive skill needs to know what the subsystems are. Rather than building subsystem discovery as application code (heuristics, planners, a dedicated discovery phase), we implement it as a mixin that tells the agent "note what you find" and a memory file where the results land. This keeps docmaint's job as orchestrator and lets the agent do the work.

Memory and mixins are general enough that users can create their own — an `api-discovery` mixin, a `tech-debt-tracker` mixin, whatever makes sense for their repo. Subsystem discovery ships as a built-in but is not special-cased.

## Concepts

**Memory** is persistent, agent-writable shared state that lives in `.docmaint/memory/`. Each file is a named memory store (YAML). The agent reads and updates these files. docmaint's job: create the directory, include relevant memory file contents in prompts, nothing else. Memory is different from `state.yaml` — state is docmaint's internal bookkeeping, memory is agent-facing knowledge that accumulates across runs.

**Mixins** are composable instruction blocks that can be included into skills. They live in `.docmaint/mixins/<name>/MIXIN.md` with the same frontmatter-plus-body format as skills. A skill opts in via `includes: [mixin-name]` in its frontmatter. When docmaint builds the prompt, it appends the mixin body and includes any memory files the mixin declares. Mixins are not standalone workflows — they are secondary behaviors.

## Project structure after this plan

```
.docmaint/
  config.yaml
  state.yaml
  memory/
    subsystems.yaml          # populated by agent via subsystem-discovery mixin
  skills/
    repo-summary/SKILL.md
    architecture-overview/SKILL.md      # includes: [subsystem-discovery]
    shared-patterns/SKILL.md
    subsystem-deep-dive/SKILL.md        # includes: [subsystem-discovery], reads subsystems memory
  mixins/
    subsystem-discovery/MIXIN.md
```

---

## Phase 1: Memory

The foundation. Useful on its own — any skill can reference a memory file without mixins.

Files involved:

- new `src/memory.ts`
- [src/commands/init.ts](/Users/arlen/dev/docmaint/src/commands/init.ts)
- [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts)
- [src/skills.ts](/Users/arlen/dev/docmaint/src/skills.ts)

What to build:

- `memory.ts`: `memoryDir(root)` returns `.docmaint/memory/` path. `loadMemoryFile(root, name)` reads a memory store by name (returns contents as string, or empty string if file doesn't exist). `listMemoryFiles(root)` returns names of memory stores.
- `init` creates `.docmaint/memory/` directory alongside config and skills.
- Add optional `memory` field to `SkillFrontmatter`: a list of memory store names the skill wants included as context.
- `buildPrompt` and `buildUpdatePrompt`: when a skill declares `memory`, load those files and include their contents in the prompt. Something like "The following is the current contents of the subsystems memory:" followed by the YAML contents, before the skill body.

Tests:

- `memory.test.ts`: `loadMemoryFile` returns contents when file exists, empty string when it doesn't. `listMemoryFiles` lists `.yaml` files in the memory directory.
- `agent.test.ts`: prompt includes memory contents when skill declares memory.

Verification:

- After `docmaint init`, `.docmaint/memory/` directory exists.
- A skill with `memory: [subsystems]` gets the contents of `.docmaint/memory/subsystems.yaml` included in its prompt (or a note that the file is empty/doesn't exist yet).

---

## Phase 2: Mixins

Composable behaviors that skills can include.

Files involved:

- new `src/mixins.ts`
- [src/skills.ts](/Users/arlen/dev/docmaint/src/skills.ts)
- [src/agent.ts](/Users/arlen/dev/docmaint/src/agent.ts)
- [src/commands/init.ts](/Users/arlen/dev/docmaint/src/commands/init.ts)
- [src/commands/ls.ts](/Users/arlen/dev/docmaint/src/commands/ls.ts)

### Mixin file format

`.docmaint/mixins/<name>/MIXIN.md`:

```yaml
---
name: subsystem-discovery
description: Discover and record subsystems encountered during documentation work.
memory:
  - subsystems
---

[instructions body]
```

Frontmatter fields: `name`, `description`, `memory` (optional list of memory store names this mixin reads/writes).

### What to build

- `mixins.ts`: parallel to `skills.ts`. Types: `MixinFrontmatter`, `Mixin`. Functions: `loadMixin`, `loadAllMixins`, `listMixins`, `projectMixinsDir`, `copyBuiltinMixins`. Very similar code to the skill equivalents.
- Add `includes` field to `SkillFrontmatter` (optional list of mixin names).
- Prompt composition in `agent.ts`: when building a prompt for a skill with `includes`, load each mixin, collect memory files from both the skill's `memory` field and all included mixins' `memory` fields, include memory contents, append mixin bodies after the skill body. The mixin body should be clearly delimited (e.g. a heading like "## Additional behavior: subsystem-discovery") so the agent understands it's a secondary task.
- `init` copies built-in mixins via `copyBuiltinMixins` (same non-destructive pattern as skills).
- `ls` shows mixins when asked. Either `docmaint ls --mixins` or just list them in a separate section of the default output.
- Built-in mixins ship in a top-level `mixins/` directory in the package (parallel to `skills/`).

### Tests

- `mixins.test.ts`: loading, listing, frontmatter parsing. Same patterns as `skills.test.ts`.
- `agent.test.ts`: prompt includes mixin body when skill has `includes`. Prompt includes memory from both skill and mixin declarations. Memory is deduplicated (if both skill and mixin declare `subsystems`, it's included once).
- `skills.test.ts`: `includes` field is parsed from frontmatter.

### Verification

- `docmaint ls` shows mixins.
- `docmaint init` copies built-in mixins into `.docmaint/mixins/`.
- A skill with `includes: [some-mixin]` produces a prompt that contains both the skill body and the mixin body plus relevant memory contents.

---

## Phase 3: Subsystem discovery and deep dive

The actual consumer. This phase is mostly writing SKILL.md and MIXIN.md files — minimal code changes.

Files involved:

- new `mixins/subsystem-discovery/MIXIN.md` (built-in)
- new `skills/subsystem-deep-dive/SKILL.md` (built-in)
- [skills/architecture-overview/SKILL.md](/Users/arlen/dev/docmaint/skills/architecture-overview/SKILL.md)

### Subsystem-discovery mixin

The mixin body instructs the agent to:

- Read `.docmaint/memory/subsystems.yaml` (included in prompt by docmaint).
- While performing its primary task, identify subsystems: cohesive groupings of related functionality with a distinct purpose, whether in their own directory or spread across files.
- For each new subsystem not already in memory, add an entry with: `name`, `description`, `key_files` (representative files, not exhaustive), `file_patterns` (globs that would match files in this subsystem).
- Do not spend extra time hunting beyond what the primary task naturally reveals.
- Do not rename or split existing entries.
- Write the updated file back to `.docmaint/memory/subsystems.yaml`.

The criteria for "worth recording as a subsystem" should be in the mixin body. Something like: a subsystem is worth recording if it has a distinct responsibility, multiple files, and would benefit from its own documentation page. A single utility file is not a subsystem.

### Subsystem-deep-dive skill

Frontmatter:

```yaml
---
name: subsystem-deep-dive
description: Deep dive into specific subsystems or services.
allowed_targets:
  - "dmdocs/subsystems/**"
output_mode: patch_or_create
file_patterns:
  - "src/**"
  - "lib/**"
  - "services/**"
memory:
  - subsystems
includes:
  - subsystem-discovery
---
```

The skill reads the subsystems memory and produces one doc per subsystem under `dmdocs/subsystems/<name>.md`. On update, it uses the changed files list and the subsystem memory to determine which subsystem docs need attention.

The skill body should instruct the agent to:

- Read the subsystems memory to know what subsystems exist.
- For each subsystem (or each affected subsystem on update), write a focused deep-dive doc.
- If the memory is empty (first run, no prior discovery), discover subsystems from the code directly and populate memory before writing docs.
- On update: match changed files against subsystem `file_patterns` in memory to determine which subsystem docs to update. Only update affected docs.

### Update architecture-overview

Add `includes: [subsystem-discovery]` to the architecture-overview skill frontmatter. No other changes to its body — it already reads the whole codebase and identifies components. The mixin just asks it to write down what it finds.

### Verification

Full init flow:

```bash
docmaint init
# architecture-overview runs, discovers subsystems, writes to memory
# subsystem-deep-dive runs, reads memory (or discovers on its own), writes per-subsystem docs
cat .docmaint/memory/subsystems.yaml    # shows discovered subsystems
ls dmdocs/subsystems/                    # one doc per subsystem
```

Update flow:

```bash
# ... change files in one subsystem, commit ...
docmaint update
# subsystem-deep-dive triggers, reads memory, updates affected subsystem doc
# architecture-overview triggers, may add newly discovered subsystems to memory
```

Incremental discovery:

```bash
# ... add a new module over several commits ...
docmaint update
# agent notices new subsystem during architecture-overview work
# adds it to memory
# subsystem-deep-dive documents it on this or next run
```

---

## Testing strategy

Focus tests on the new machinery (memory loading, mixin loading, prompt composition), not on the quality of agent-written docs.

- Memory: load, list, handle missing files and empty directory.
- Mixins: load, list, parse frontmatter, copy built-ins.
- Prompt composition: memory inclusion, mixin body appending, deduplication of memory references.
- Skill frontmatter: `includes` and `memory` fields parsed correctly.
- Integration: `init` creates memory directory and copies mixins.

Do not test:

- Whether the agent actually discovers subsystems correctly (that's prompt quality, not code correctness).
- The specific contents of built-in mixin or skill bodies.

---

## Spec updates

`docs/spec.md` should be updated to cover memory and mixins as part of this work. Specifically:

- A new section on memory (what it is, where it lives, how skills/mixins reference it).
- A new section on mixins (file format, how `includes` works, how they compose with skills).
- Update the project structure diagram to show `memory/` and `mixins/`.
- Update the subsystem-deep-dive skill description to reflect the mixin-based approach.
- Update the skill file format section to document `includes` and `memory` fields.

---

## Explicitly deferred

- Deterministic per-subsystem routing (docmaint invoking the skill once per affected subsystem based on memory). If the agent proves unreliable at scoping which subsystem docs to update, this can be added later without changing the memory or mixin design.
- Memory validation or schema enforcement. The memory file format is defined by mixin instructions, not by docmaint code.
- Mixin conditionals (a mixin that only activates under certain conditions). For now, if a skill includes a mixin, it always runs.
- `service-interactions` skill (cross-repo, different problem).
