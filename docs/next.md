# Next

Things to implement after the initial plan is complete.

- **Streaming progress during agent runs.** Use `--output-format stream-json` when invoking Claude, parse the event stream, and print a live status line showing what the agent is doing (reading files, writing docs, etc.) instead of sitting silent until completion.
- **Gitignore guidance for users.** The docmaint repo's `.gitignore` ignores `.docmaint/` and `dmdocs/` for development purposes. Users of the tool will want to commit their docs (and probably their config/skills). Consider having `docmaint init` suggest or create appropriate `.gitignore` entries.
- **Configurable prompt wrapper.** `buildPrompt` and `buildUpdatePrompt` hardcode the system-level instructions that wrap each skill body (role context, "write under docs_dir", "update not rewrite", etc.). This should be user-configurable — e.g. a template file in `.docmaint/` that users can edit to change how skills are framed to the agent.
