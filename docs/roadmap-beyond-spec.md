# Possible Roadmap Beyond Current Spec

This document captures product directions that are not required by the current `docs/spec.md`, but could make `docmaint` significantly more useful on real teams and real repositories.

The point is not to expand scope for its own sake. The point is to identify additions that strengthen `docmaint` as a documentation maintenance system rather than just a prompt wrapper around an agent CLI.

## How To Read This

- **Must-have** means high-leverage additions that would materially improve trust, usefulness, or scale.
- **Good next** means valuable follow-on work once the core product surface is solid.
- **Interesting later** means plausible extensions that could be powerful, but should wait until the main workflow is clearly working.

## Must-Have

### Coverage And Gap Detection

Detect important code or system surfaces that do not have documentation yet.

Examples:

- major packages or services with no corresponding docs
- public APIs with no overview or usage notes
- key schemas, jobs, commands, or workflows with no explanation

Why it matters:

Updating existing docs is only half the job. Real repos also fail because important things were never documented in the first place.

### Staleness Detection

Flag docs that are likely out of date based on code changes, structural drift, or long periods without refresh.

Why it matters:

Useful docs can still be wrong. A good maintenance tool should be able to say "this probably needs attention" before or even without rewriting it.

### Review Mode

Add a mode that proposes documentation work without immediately editing files.

Examples:

- docs likely affected by this change
- sections that should be rewritten
- a summary of why each doc is in scope
- optional draft patch for review

Why it matters:

This is one of the strongest trust-building features for teams that are not ready to let the tool write directly on every run.

### Evidence And Confidence Output

Show the concrete repo evidence behind a documentation update recommendation or generated change.

Examples:

- files read
- diffs considered
- APIs or schemas referenced
- which changed files triggered which doc tasks

Why it matters:

The user should be able to understand why the tool thinks a doc changed, not just see the result.

### Documentation Quality Checks

Add lightweight checks that validate the documentation surface itself.

Examples:

- broken internal links
- orphaned docs
- empty placeholder sections
- docs that refer to files or commands that no longer exist

Why it matters:

Even if generated text is acceptable, the overall docs set can still degrade in obvious ways. A maintenance tool should catch that.

## Good Next

### PR-Aware And CI-Aware Operation

Support workflows that run against a branch, PR, or CI job instead of only local ad hoc usage.

Examples:

- "these docs are likely affected by this PR"
- "this change should update architecture or onboarding docs"
- CI warnings when tracked docs are stale relative to the diff

Why it matters:

This moves `docmaint` from a personal tool to a team workflow.

### API And Schema-Aware Documentation

Treat OpenAPI, GraphQL, protobuf, SQL schema, queue contracts, and CLI surfaces as first-class documentation inputs.

Why it matters:

Many of the most important docs in real systems are interface docs. Those are also the places where drift hurts the most.

### Monorepo And Package Awareness

Understand packages, apps, libraries, shared modules, and workspace boundaries as explicit documentation units.

Why it matters:

Large repos often need better structure than just "repo docs" and "changed files." This would make targeted updates much more accurate.

### Protected Sections

Allow parts of docs to be marked as human-owned and not automatically rewritten.

Why it matters:

Teams often want generated docs, but not at the cost of losing curated context, policy notes, or opinionated explanations.

### Change Budgeting

Limit how much a run can rewrite.

Examples:

- maximum files touched
- maximum sections changed
- maximum diff size before requiring confirmation

Why it matters:

This is another trust feature. It prevents a maintenance pass from becoming an uncontrolled rewrite.

## Interesting Later

### Documentation Dependency Graph

Track which docs depend on which code areas, configs, schemas, or other docs.

Why it matters:

This could make update planning and staleness detection much smarter, but it is probably more system than the product needs at first.

### Ownership And Routing

Map docs or system areas to teams or maintainers.

Examples:

- auth docs belong to platform
- billing docs belong to revenue systems
- review requests routed to likely owners

Why it matters:

Helpful for larger organizations, but not required to prove the product on smaller teams.

### Question-Driven Documentation

Generate or refresh docs around recurring developer questions rather than only around static doc categories.

Examples:

- how auth actually works
- how retries behave
- where a request enters and exits the system

Why it matters:

Potentially very useful, but it risks turning the product toward general knowledge synthesis unless kept narrow.

### Onboarding Packs

Produce curated reading paths for new contributors based on repo role, service area, or developer task.

Why it matters:

This is compelling, but should come after the core docs themselves are reliable.

### Decision Log Synthesis

Infer possible architecture decisions or tradeoffs from code, config, and docs, then draft ADR-like notes for review.

Why it matters:

Interesting, but much easier to get wrong than straightforward repo documentation.

## Suggested Priority

If `docmaint` expands beyond the current spec, the strongest order is:

1. coverage and gap detection
2. staleness detection
3. review mode
4. evidence and confidence output
5. documentation quality checks
6. PR-aware and CI-aware operation

That sequence keeps the product focused on maintainability and trust. It pushes `docmaint` further toward "documentation control plane for a repo" and away from "yet another way to run an agent prompt."
