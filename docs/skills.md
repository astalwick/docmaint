Yes, I think that makes a lot of sense.

And I’d go a bit further:

**you probably want “skills” to be a first-class extension surface, but not the only logic surface.**

That distinction matters.

## Why this is a good idea

Your intuition is right that some documentation behaviors are not just “one prompt.”

They are more like:

- a repeatable workflow
- a scoped editing strategy
- a prompt plus rules plus expected inputs/outputs
- sometimes a mini tool-using routine

Examples:

- update architecture overview from changed service boundaries
- synthesize shared patterns across modules
- refresh a service interaction doc after API/schema changes
- bootstrap subsystem docs from code layout

Those are much closer to **skills** than to single prompt templates.

So a structure like this is pretty natural:

```text
.docmaint/
  skills/
    architecture/
      overview/
      service-interactions/
      system-map/
    patterns/
      eventing/
      error-handling/
      dependency-injection/
    repo-summary/
      tldr/
      onboarding/
    subsystems/
      service-deep-dive/
      module-deep-dive/
```

## The big advantage

This gives you a nice split between:

- **docmaint core**
  - planning
  - scoping
  - state
  - verification
  - budgets
  - task selection

- **skills**
  - how to perform a particular documentation task well
  - what files to inspect
  - what structure to preserve
  - what intermediate steps to follow
  - what output shape is expected

That is a very healthy boundary.

## I would not make skills “just prompts”

I would make each skill a small bundle.

For example, each skill could contain some combination of:

- instructions
- expected inputs
- task-specific heuristics
- output schema
- verification hints
- optional helper scripts

Something like:

```text
skills/
  architecture/
    overview/
      SKILL.md
      input-schema.json
      output-schema.json
      checks.py
      examples/
```

or even simpler:

```text
skills/
  architecture/
    overview.md
    service-interactions.md
```

depending on how lightweight you want v1 to be.

The important point is that a skill is:
**a reusable documentation behavior**
not merely
**a blob of prompt text**

## Yes, users should be able to customize them

I think that is one of the strongest parts of this idea.

You can ship a default set of built-in skills, but let users:

- edit them
- replace them
- add new ones
- disable ones they do not want
- make repo-specific variants

That fits very well with open source and with the repo-local philosophy.

For example:

- one team may want very terse architecture docs
- another may want heavy operational detail
- one org may care a lot about service boundaries
- another may care more about domain concepts and invariants

Skills give them a clean place to encode that.

## The nice part: it matches existing agent ecosystems

This is also intuitively compatible with how people already think about agent extensions:

- Claude has skills
- Cursor has rules/hook patterns
- people already organize agent behavior into reusable task modules

So if `docmaint` has its own skill folders, that will feel natural rather than weird.

## My one caution

Do not let “skills” become the whole architecture.

Because some things should still live in core code, not in skill text.

I would keep these in the core engine:

- change detection
- plan generation
- budget enforcement
- file allowlists
- verification
- state transitions
- task scheduling

And let skills handle:

- task execution strategy
- document-specific guidance
- section structure expectations
- how to synthesize a certain kind of doc
- what “good” looks like for that doc type

In other words:

**core decides what to do**
**skill decides how to do that class of documentation work**

That is probably the cleanest split.

## A good mental model

A skill should answer questions like:

- For this kind of doc task, what source files should be read?
- What existing doc sections should be preserved?
- What output shape is expected?
- What should be summarized versus deeply explained?
- What common mistakes should be avoided?
- What facts are important enough to carry forward into repo memory?

That is more powerful than a plain prompt file.

## Good possible structure

For a practical v1, I’d probably do something like:

```text
.docmaint/
  config.yaml
  skills/
    architecture/
      overview/
        SKILL.md
        schema.yaml
      interactions/
        SKILL.md
        schema.yaml
    patterns/
      shared-pattern/
        SKILL.md
        schema.yaml
    systems/
      deep-dive/
        SKILL.md
        schema.yaml
```

Where `SKILL.md` includes:

- purpose
- when to use
- inputs
- steps
- output expectations
- constraints

And `schema.yaml` says:

- required inputs
- allowed targets
- expected sections
- maybe required headings

That would already be quite good.

## How it would work in practice

A run might look like:

1. `docmaint` planner decides:
   - this is an `architecture/overview` update
   - also a `systems/deep-dive` update for auth

2. `docmaint` loads the corresponding skill definitions

3. `docmaint` builds a constrained prompt package using:
   - the plan
   - the skill instructions
   - repo facts
   - source files
   - target docs

4. `docmaint` shells out to Claude/Codex

5. `docmaint` verifies output against skill expectations

That’s a very workable design.

## Should users be able to publish/share skills?

Probably yes, eventually.

Not because you need a marketplace, but because it’s genuinely useful for open source:

- “Rails monolith doc skills”
- “microservice architecture doc skills”
- “event-driven system doc skills”
- “Go service deep-dive skill pack”

Even if that starts as “copy this folder into `.docmaint/skills/`”, that’s enough.

## My recommendation

Yes:

- have a `skills/` folder
- let skills be repo-local and editable
- treat them as modular doc workflows, not just prompts
- keep planning/budget/verification in core
- let the planner pick skills based on task type

So the answer is not just “yes, expose prompts.”

It is:

**yes, expose doc-task behaviors as skill bundles, with prompts as one component inside them.**

That gives you flexibility without turning the whole system into an unstructured pile of prompt text.

The next thing I’d probably define is the minimal shape of a skill file — basically, what fields a skill needs so `docmaint` can execute it predictably.
