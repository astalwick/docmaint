Here’s a high-level requirements list based on what you’ve described and where we converged.

## Core product shape

- `docmaint` is a **CLI-first tool**
- It is **open source, opinionated, and file-first**
- It is **not** a general-purpose agent harness
- It should work as a **thin orchestration layer around existing coding-agent CLIs**
- Initial execution backends are **Claude Code CLI** and possibly **Codex CLI**
- A native provider/API-key backend may be added later, but is **not required for v1**

## Primary design goal

- Automatically generate and maintain structured markdown documentation for codebases
- Work **with** developers’ existing agent workflows rather than replacing them
- Optimize for **practical usefulness and reliability**, not platform complexity

## Interaction model

- The main interface is a **command-line tool**
- Developers can run it manually
- It can also be invoked from:
  - Claude Code hooks
  - CI workflows
  - schedulers / cron
  - Ralph-like outer loops

- In v1, writing is performed by **shelling out to an installed/authenticated agent CLI**
- No separate API key should be required in delegate mode

## Delegate-mode requirements

- `docmaint` must support a mode with:
  - no internal model
  - no API key
  - no provider integration

- In that mode, it must:
  - inspect repo state deterministically
  - generate a structured plan / task list
  - invoke `claude` or `codex` CLI to perform the actual markdown writing
  - verify the result afterward

## Documentation requirements

- Output format must be **Markdown**
- Documentation must be **structured and layered**
- It should support at least:
  - repo TL;DR / summary
  - architecture overview
  - subsystem / major-system deep dives
  - shared patterns / conventions
  - cross-system and cross-service interaction docs

- It should make it easy to go from high-level understanding to detailed drill-down

## Multi-repo requirements

- The system must be **multi-repo aware**
- It should support documenting:
  - individual repos
  - multiple related services
  - how those services interact

- It should support a model where:
  - local docs live in each repo
  - optional federated/system docs can live in a central docs repo or workspace

## Maintenance / autonomy requirements

- Docs must be able to **continuously maintain themselves**
- The system should support two types of maintenance:
  - **reactive** updates from code changes / commits / PRs
  - **proactive** audits to detect weak, stale, or missing documentation

- It should be able to identify:
  - stale docs
  - undocumented patterns
  - important architecture drift
  - missing cross-repo explanations

## Version-control requirements

- Docs must be **version controlled**
- State should be stored in **files in the repo**, not hidden in a proprietary backend
- The tool should work naturally with git:
  - reading diffs
  - updating tracked docs
  - optionally creating commits/PR-ready changes

## State and memory requirements

- The tool should keep lightweight persistent state in files, likely under something like `.docmaint/`
- State should be human-inspectable and easy to edit
- Persistent state may include:
  - config
  - task list / work orders
  - learned repo facts
  - prior plans
  - audit/staleness data
  - run history

- “Learning” should focus on **documentation-relevant facts**, not broad autonomous-agent journaling

## Task model requirements

- The system should use a **bounded task/work-order model**
- It should not behave like an open-ended coding agent
- Tasks should be documentation-specific, such as:
  - create bootstrap docs
  - update affected docs after a change
  - refresh architecture overview
  - record a new shared pattern
  - audit for stale or missing docs
  - update cross-service interaction docs

## Planning requirements

- `docmaint` must own the **planning/scoping layer**
- Planning should be possible **without an LLM**
- The planner should use deterministic inputs such as:
  - git diffs
  - changed files
  - path-to-doc mappings
  - public interface/schema changes
  - dependency/service graph changes
  - staleness and coverage rules

- The output of planning should be a structured work order that an external agent can execute

## Agent handoff requirements

- Handoffs between `docmaint` and agent CLIs must be explicit and inspectable
- A typical run should produce:
  - a plan file
  - a constrained agent prompt
  - markdown edits
  - a verification result

- `docmaint` should constrain agent execution by specifying:
  - which source files matter
  - which docs may be edited
  - whether new files may be created
  - structure preservation requirements

## Verification requirements

- `docmaint` should verify documentation changes after the agent writes them
- Verification should include at least:
  - only allowed docs were modified
  - required structure/headings remain valid
  - markdown is valid
  - internal links / references are reasonable
  - output matches the requested plan scope

## Budget / limiter requirements

- The system must have a limiter stronger than “run until tokens are exhausted”
- Budgeting should be policy-based, not just token-count-based
- It should support limits on things like:
  - files scanned
  - doc surfaces updated
  - cross-repo breadth
  - task depth
  - frequency of proactive runs
  - whether to defer work instead of doing it now

- It should allow different budgets for:
  - small local changes
  - merged PRs
  - nightly audits
  - larger cross-repo synthesis runs

## Configuration requirements

- Configuration should be **small, file-based, and opinionated**
- It should define things like:
  - where docs live
  - doc structure/surfaces
  - repo/service mappings
  - basic budget policies
  - update triggers
  - allowed write scope

- It should prefer convention over extreme flexibility

## Usability requirements

- The system should be easy to understand and hack on
- It should feel more like:
  - a linter
  - a build tool
  - a git-aware maintainer

- And less like:
  - a full platform
  - a chat app
  - a replacement IDE agent runtime

## Non-goals / exclusions

- Do not build a new general-purpose agent harness in v1
- Do not require a hosted control plane
- Do not require a separate database-backed memory system
- Do not make monetization/platform concerns drive the architecture
- Do not optimize first for enterprise workflows over local repo usefulness

## V1 philosophy

- Be **small, inspectable, and useful**
- Be **Ralph-like in execution shape**
- Be **docs-specialized in behavior**
- Use existing agent CLIs as the writing engine
- Keep all important state and handoffs visible on disk

If you want, I can turn this into a cleaner project-style spec with sections like “Goals,” “Non-goals,” “Functional requirements,” and “Design principles.”
