Here’s a clean high-level product document for what you’re building.

# docmaint

## What it is

`docmaint` is an open source CLI that continuously generates and maintains structured markdown documentation for codebases.

It is designed to work with existing coding-agent tools like Claude Code and Codex CLI, instead of replacing them. It does not try to be a new agent harness, IDE, or platform. It is a focused automation layer for documentation.

At a high level, it behaves like a docs-specialized autonomous loop:

- it inspects a repo
- decides what documentation work needs to happen
- invokes an existing agent CLI to write or update docs
- verifies the result
- stores lightweight state so the next run gets smarter and more targeted

The shape is closer to Ralph than to a full standalone agent runtime. It is a narrow, opinionated tool for one job: keeping repository and system documentation useful and up to date.

---

## Why it exists

Codebases change constantly. Documentation usually does not.

Most repos start with a decent README, a few architecture notes, maybe some onboarding docs, and then those docs slowly rot:

- architecture docs stop matching reality
- subsystem responsibilities drift
- shared patterns go undocumented
- cross-service behavior becomes tribal knowledge
- new contributors have to reverse-engineer the repo from scratch

AI coding tools make this more urgent, not less. As code changes get cheaper and faster, drift between code and docs gets worse.

There are plenty of capable coding agents now, but very little that gives documentation the same kind of ongoing maintenance loop. Existing agent tools can write docs, but they usually do so ad hoc, without durable structure, targeted planning, or continuity over time.

`docmaint` exists to fill that gap.

It is meant to answer a simple question:

**What would it look like if documentation had its own maintainer loop?**

Another way to say it:

- Claude Code and Codex are the writing engines
- `docmaint` is the repo-local control plane for documentation work

The value is not "another way to run an agent." The value is giving a repository a shared, inspectable documentation workflow: what docs exist, how they are structured, what should update after a code change, and what state carries forward to the next run.

---

## Who it’s for

`docmaint` is for developers and teams who:

- use coding-agent tools already
- want docs to stay useful without manual discipline
- prefer markdown and git over proprietary knowledge systems
- want something inspectable and hackable
- are fine with an opinionated CLI-first workflow

It is especially for people working in:

- medium-to-large repos
- monorepos
- multi-service systems
- fast-moving teams where architecture drift is common
- codebases where onboarding currently depends too much on tribal knowledge

It is not mainly for people looking for:

- a hosted knowledge platform
- a company wiki replacement
- an enterprise documentation portal
- a fully general autonomous coding framework

---

## Core idea

`docmaint` treats documentation as something that can be maintained continuously, not just written once.

It does this by combining four things:

### 1. Deterministic planning

Before any model is involved, `docmaint` inspects repo state and determines what docs are likely affected.

That planning is based on concrete repo facts such as:

- git diff
- changed files
- public API or schema changes
- dependency or service-boundary changes
- staleness and coverage rules
- repo-to-doc mappings

So the tool is not just “ask an LLM what docs to write.” It first decides what work is actually in scope.

### 2. Existing agent CLIs as the writing engine

In v1, `docmaint` does not require its own model API key.

Instead, it shells out to an installed/authenticated coding-agent CLI such as Claude Code or Codex CLI. The external agent does the fuzzy part:

- reading code context
- synthesizing prose
- editing markdown

`docmaint` does the control part:

- what docs to touch
- which sources matter
- what skill/workflow to use
- what is allowed to change
- how to verify the result afterward

### 3. Structured documentation surfaces

The docs are not treated as one giant blob.

`docmaint` assumes documentation should have layers, such as:

- repo summary / TL;DR
- architecture overview
- subsystem or service deep dives
- shared patterns and conventions
- cross-service interaction docs

That structure makes it possible to target updates and keep documentation coherent over time.

### 4. Persistent repo-aware state

`docmaint` keeps lightweight state in files under the repo, likely in something like `.docmaint/`.

This state might include:

- task/work-order queue
- learned repo facts
- staleness or coverage info
- prior plans
- run history

The goal is not to build a mysterious memory system. The goal is just to ensure that the tool can improve over repeated runs and avoid re-discovering the same repo truths every time.

---

## What makes it different

The point of `docmaint` is not that it can generate markdown.

Lots of things can generate markdown.

The point is that it is a **documentation maintenance system**, which means it cares about:

- what docs should exist
- which ones are stale
- which ones are affected by a code change
- how docs should be structured
- how to keep explanations coherent across time
- how to work across multiple repos or services
- how to limit cost and scope
- how to preserve useful docs rather than rewriting everything

It is not trying to be smarter than Claude or Codex at writing prose. It is trying to be better than an ad hoc prompt at maintaining documentation as a system.

---

## High-level workflow

A typical run looks like this:

### 1. Inspect

`docmaint` reads repo state:

- diff
- file changes
- relevant config
- prior state
- existing docs

### 2. Plan

It decides what documentation tasks exist.

Examples:

- update architecture overview
- refresh auth subsystem doc
- add or revise a shared pattern doc
- update service interaction notes
- flag stale docs for later review

### 3. Select a skill

Each task maps to a documentation skill.

A skill is more than a prompt. It is a reusable workflow bundle for a documentation task type, including:

- instructions
- expected inputs
- output constraints
- style guidance
- verification expectations

### 4. Delegate writing

`docmaint` invokes an external agent CLI like Claude Code, passing:

- the plan
- the selected skill
- relevant source files
- target docs
- editing constraints

The agent writes or patches the markdown.

### 5. Verify

`docmaint` checks the output:

- only allowed files changed
- required structure still exists
- markdown is valid
- output matches scope

### 6. Persist state

It updates its task/history/facts files so later runs can build on what it learned.

---

## Delegate mode

The first version is expected to run mainly in delegate mode.

That means:

- `docmaint` has no internal LLM
- `docmaint` has no provider API key
- `docmaint` shells out to an installed/authenticated agent CLI

This is important because it lowers adoption friction and fits how many developers already work today. If someone already has Claude Code or Codex CLI installed, `docmaint` can ride on top of that.

Later, a native provider backend can be added, but that is not required for the tool to be useful.

---

## Skills

One important part of the design is that documentation behaviors should be customizable.

Some documentation tasks are not just “one prompt.” They are better modeled as repeatable skills or workflows.

Examples:

- updating architecture overview
- documenting shared patterns across a repo
- maintaining service interaction docs
- bootstrapping a subsystem deep dive

So `docmaint` will likely expose repo-local skill definitions in something like a `skills/` folder.

This lets users:

- inspect the default behaviors
- customize them for their repo
- add new documentation skills
- adapt the tool to different architectures or team preferences

This keeps the system flexible without needing to turn the entire tool into a generic platform.

---

## Multi-repo awareness

`docmaint` should work for one repo, but it should also support multiple related repos.

Many real systems are not one codebase. They are a set of services, libraries, jobs, frontends, and infra repos that interact.

So the tool should support:

- repo-local docs
- a shared understanding of service relationships
- cross-repo interaction docs
- optional federated/system-level docs in a central location

The goal is not just to explain what each service does in isolation, but how the whole system fits together.

---

## Budgeting and limits

A core requirement is that the tool should not just burn tokens endlessly.

So `docmaint` should have a budget model that controls scope in practical terms:

- how many files to inspect
- how many doc surfaces to update
- whether to defer broader work
- whether to run local-only or cross-repo updates
- whether a task is worth doing now

This matters because documentation maintenance should be continuous and sustainable, not “use all available model capacity every run.”

---

## What it is not

`docmaint` is not:

- a replacement for Claude Code or Codex
- a new autonomous coding platform
- a general-purpose agent harness
- a knowledge graph startup
- a wiki product
- a dashboard-heavy enterprise system

It is a Unixy, git-friendly tool that helps documentation stay alive.

---

## Design principles

### Work with existing tools

Do not replace the agent harness developers already use.

### Keep everything visible

Plans, state, docs, and configuration should live in files and be inspectable.

### Prefer structure over sprawl

Documentation should be layered and navigable, not a pile of generated text.

### Keep the outer loop simple

Small CLI, obvious shell-outs, obvious state files, obvious prompts/skills.

### Make the fuzzy parts explicit

Use agents for writing and synthesis, but keep planning and constraints visible.

### Be opinionated

The tool should have a strong default approach instead of trying to satisfy every possible workflow.

### Optimize for practical usefulness

The bar is not “beautiful architecture.” The bar is “works well in a real repo.”

---

## V1 shape

The first useful version probably looks like this:

- open source CLI
- file-based config and state
- markdown docs in repo
- skills in a repo-local folder
- deterministic planning
- shell-out to Claude Code or Codex CLI for writing
- verification after edits
- lightweight task and repo-fact memory

That is enough to make the tool real.

---

## In one sentence

`docmaint` is an open source CLI that gives codebases a documentation maintainer loop, using existing coding-agent CLIs to continuously generate and keep structured markdown docs up to date.

If you want, I can turn this into a `README`-style first draft for the repo homepage.
