# Ideas

Inspired by [Harness engineering: leveraging Codex in an agent-first world](https://openai.com/index/harness-engineering/).

## ~~Agent map skill~~

Done. The `docs-index` skill generates a CONTENTS.md table of contents. It uses `final: true` to run after all other skills.

## `docmaint check` command

A dry-run command that reports doc staleness without invoking the agent. Reports commit distance from baseline, references to files/functions that no longer exist, and missing cross-links. CI-friendly — meant to run in pipelines and fail when docs drift too far from code reality. Maps their "mechanical validation" pattern.

## ~~Cross-linking in generated docs~~

Done. The `docs-awareness` mixin instructs the agent to use relative markdown links between generated docs and cross-reference instead of duplicating.

## ~~Audit skill type~~

Done. The `review` skill uses `after_only: true` to run as a post-pass after other skills, reviewing generated docs for accuracy and clarity against source code.
