# Next

Things to implement after the initial plan is complete.

- **CLI to refresh skills without rerunning docs.** Add a command that copies any new built-in skills into `.docmaint/skills/` without running `init` again and without rerunning the documentation agent.
- **Gitignore guidance for users.** The docmaint repo's `.gitignore` ignores `.docmaint/` and `dmdocs/` for development purposes. Users of the tool will want to commit their docs (and probably their config/skills). Consider having `docmaint init` suggest or create appropriate `.gitignore` entries.
- **Configurable prompt wrapper.** `buildPrompt` and `buildUpdatePrompt` hardcode the system-level instructions that wrap each skill body (role context, "write under docs_dir", "update not rewrite", etc.). This should be user-configurable — e.g. a template file in `.docmaint/` that users can edit to change how skills are framed to the agent.
- Ability to completely rerun a single skill or multiple skills. Eg, init will just regenerate all docs, update is scoped by files modified in a commit, but ... I just want to re-run a single skill altogether.
