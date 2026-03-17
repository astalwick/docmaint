# Next

Things to implement after the initial plan is complete.

- ~~**Configurable prompt wrapper.** `buildPrompt` and `buildUpdatePrompt` hardcode the system-level instructions that wrap each skill body (role context, "write under docs_dir", "update not rewrite", etc.). This should be user-configurable — e.g. a template file in `.docmaint/` that users can edit to change how skills are framed to the agent.~~ Done. `renderPrompt` replaces the old hardcoded builders. Skills use template variables (`{docs_dir}`, `{changed_files}`, etc.) directly in their SKILL.md bodies. The wrapper prompt file idea was dropped — skills own their own prompt structure.
- ~~Ability to completely rerun a single skill or multiple skills.~~ Done. `docmaint run --skill <name>` runs specific skills by name.
- ~~**Closing message is docmaint-specific.** The "Git note" at the end of `init` says "in a real project" and "This repo ignores them for docmaint development" — that's developer-facing, not user-facing. Should be a generic message about committing docs.~~ Done. Init now says "Ready. Run `docmaint run` to generate documentation."
- ~~**Silent scaffolding.** `copyBuiltinSkills` returns `{ added, skipped }` but the result is discarded. Same for mixins. Users get no feedback about what was created in `.docmaint/`. Should log which skills/mixins were added vs skipped.~~ Done. Init logs added and already-present skills/mixins.
- ~~**`service-interactions` runs on single-repo setups.**~~ Fixed: cross-repo skills are now skipped when there's only one repo at `.`.
- **No confirmation before starting expensive work.** `init` no longer spawns agents (it only scaffolds), but `run` still starts immediately without a confirmation prompt.
- **No progress framing.** Shows "Running skill: <name>" but not (1/N) style counters.
- ~~**Skill ordering is fragile.** `loadAllSkills` uses `readdirSync` (alphabetical). Architecture-overview populates subsystems memory that subsystem-deep-dive reads — works by accident because "a" < "s". Needs an explicit ordering mechanism (priority field, depends_on, etc.).~~ Done. Skills now support `final: true`, `after_only: true`, and `after: [<names>]` frontmatter for explicit ordering.
- **No prerequisite checks.** Config and skills directory are checked, but no validation for agent binary or git repo.
- **`allowed_targets` hardcoded to `dmdocs/`.** Skills have `allowed_targets: ["dmdocs/overview.md"]` in frontmatter, but the user can configure `docs_dir` to anything. These aren't rewritten dynamically or enforced at runtime — misleading if the user changes docs_dir.
- **No summary of output.** After all skills complete, just "Done." No list of files created/modified.
- ~~**No mention of `update` after init.**~~ Moot. The command is now `run`, not `update`. Init message says "Run `docmaint run`."
- **`output_mode` isn't used.** Every skill declares `output_mode: patch_or_create` but it's never read at runtime. Either use it or remove it from the frontmatter.

- ~~Some way to run docs-index after all primary skills have run.~~ Done. `final: true` frontmatter makes a skill run after all other skills complete.
