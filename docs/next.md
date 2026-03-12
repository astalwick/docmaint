# Next

Things to implement after the initial plan is complete.

- **Configurable prompt wrapper.** `buildPrompt` and `buildUpdatePrompt` hardcode the system-level instructions that wrap each skill body (role context, "write under docs_dir", "update not rewrite", etc.). This should be user-configurable — e.g. a template file in `.docmaint/` that users can edit to change how skills are framed to the agent.
- Ability to completely rerun a single skill or multiple skills. Eg, init will just regenerate all docs, update is scoped by files modified in a commit, but ... I just want to re-run a single skill altogether.
- **Closing message is docmaint-specific.** The "Git note" at the end of `init` says "in a real project" and "This repo ignores them for docmaint development" — that's developer-facing, not user-facing. Should be a generic message about committing docs.
- **Silent scaffolding.** `copyBuiltinSkills` returns `{ added, skipped }` but the result is discarded. Same for mixins. Users get no feedback about what was created in `.docmaint/`. Should log which skills/mixins were added vs skipped.
- **`service-interactions` runs on single-repo setups.** It's a `cross_repo` skill designed for multi-repo. For a single repo at `.`, it still runs and produces a meaningless cross-repo interactions doc. Should skip cross-repo skills when there's only one repo.
- **No confirmation before starting expensive work.** `init` immediately spawns agent sessions without asking. No dry-run, no "This will run 5 skills. Continue?" prompt. Surprising for first-time users.
- **No progress framing.** User sees `Running skill: architecture-overview` but not that it's 1 of 5. Should show `(1/4)` style progress.
- **Skill ordering is fragile.** `loadAllSkills` uses `readdirSync` (alphabetical). Architecture-overview populates subsystems memory that subsystem-deep-dive reads — works by accident because "a" < "s". Needs an explicit ordering mechanism (priority field, depends_on, etc.).
- **No prerequisite checks.** Doesn't verify the agent binary exists, doesn't verify the directory is a git repo (`getCurrentCommit` throws a raw execFileSync error), doesn't warn if docs already exist.
- **`allowed_targets` hardcoded to `dmdocs/`.** Skills have `allowed_targets: ["dmdocs/overview.md"]` in frontmatter, but the user can configure `docs_dir` to anything. These aren't rewritten dynamically or enforced at runtime — misleading if the user changes docs_dir.
- **No summary of output.** After all skills complete, just "Done." Should list files created, or at minimum say "Generated N docs under dmdocs/".
- **No mention of `update` after init.** First-time users don't know `update` exists. Closing message should say "Run `docmaint update` after code changes to refresh docs."
- **`output_mode` isn't used by init.** Every skill declares `output_mode: patch_or_create` but `init.ts` never reads it. The prompt always says "Create." Either use it or remove it from the frontmatter.
- Ability to pass in 'model' and 'effort' by CLI flag or in the skill directly.
