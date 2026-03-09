# Ideas

Inspired by [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/).

## Agent map skill

A skill that produces a short index/TOC file agents read first, pointing to all other generated docs. Maps the article's "give Codex a map, not a manual" pattern — a small, stable entry point with pointers to deeper sources of truth. This becomes the agent-optimized navigation layer over the full doc set.

## `docmaint check` command

A dry-run command that reports doc staleness without invoking the agent. Reports commit distance from baseline, references to files/functions that no longer exist, and missing cross-links. CI-friendly — meant to run in pipelines and fail when docs drift too far from code reality. Maps their "mechanical validation" pattern.

## Cross-linking in generated docs

A mixin that instructs the agent to include relative links to other docmaint-generated docs, enabling progressive disclosure. Agents start with one doc and follow links to go deeper, rather than loading everything upfront. Could also maintain a "read next" chain across the doc set.

## Audit skill type

Skills that compare existing docs against actual code behavior and report drift, rather than rewriting from scratch. Lighter weight than a full update — flags what's stale and what's wrong without regenerating. Could produce a drift report or open targeted fix-up suggestions. Complements the current write-focused skill model with a validation-focused one.
