# Product Positioning

## Question

Is `docmaint` actually useful, or is it already achievable directly in Claude Code or Codex?

## Short answer

`docmaint` is useful if it stays focused on repo-local, git-aware documentation maintenance.

It is not especially differentiated if it becomes just a thin wrapper around a model CLI that runs prompts, loops, or background tasks. Claude Code and Codex already cover a lot of that surface.

## What Claude Code and Codex already do

Current model tools already provide much of the generic agent workflow:

- interactive repo-aware sessions
- reusable slash commands / skills
- one-off automation
- recurring or scheduled execution
- transcript/history UX
- built-in approvals and sandboxing

Notable examples:

- Claude Code now supports scheduled prompts with `/loop`
- Codex supports non-interactive runs with `exec`
- Codex app supports recurring background automations

That means `docmaint` should not compete on "agent that can run prompts repeatedly."

## What `docmaint` adds

The useful part of `docmaint` is the deterministic orchestration around the model, not the model invocation itself.

Today the core value is:

- repo-local config in `.docmaint/config.yaml`
- repo-local run state in `.docmaint/state.yaml`
- git-based baseline tracking for incremental updates
- skill routing based on changed files
- stable docs output conventions
- project-owned skills under `.docmaint/skills/`
- backend portability across `claude` and `codex`

This turns documentation upkeep into an inspectable repository workflow instead of a per-user prompt habit.

## The real product

The strongest version of `docmaint` is:

> "Given this repo, these skills, and this last documented commit, determine what documentation work should run now and write it in the right place."

That is stronger than:

> "Run this agent prompt again later."

The model CLIs are good at execution. `docmaint` is useful when it provides shared policy and repeatable repo behavior.

## What to lean into

Good product direction:

- preview what would run before invoking an agent
- show which files changed and which skills matched
- make the baseline commit explicit and inspectable
- keep config, state, and skills versionable in the repo
- support multiple agent backends without changing project workflow
- keep the output layout predictable

These are workflow and maintainability features that the raw CLIs do not naturally provide as a shared project contract.

## What not to build unless necessary

Areas where the model CLIs are likely to keep catching up quickly:

- generic chat UX improvements
- generic scheduling and reminders
- transcript browsing
- basic reusable prompt execution
- generic autonomous loops

If `docmaint` builds too much of that surface itself, it risks becoming redundant.

## Product thesis

`docmaint` should be a documentation control plane for repositories, not a competing general-purpose agent shell.

The value is:

- documentation runs are tied to git state
- documentation behavior is declared in repo files
- teams can inspect and review how docs are maintained
- the same workflow works across supported agent backends

If it stays there, it has a clear reason to exist even as Claude Code and Codex continue to improve.
