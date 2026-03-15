# docmaint

`docmaint` is a CLI that keeps your repository's documentation in sync with your code. It watches for git changes, selects relevant documentation tasks (called "skills"), and runs an AI agent — `claude` or `codex` — to generate or update Markdown files automatically.

Instead of writing docs from scratch or manually auditing what's stale, you run `docmaint run` after making code changes. The tool figures out which docs need attention based on which files changed, assembles a focused prompt, and hands it to the agent. The result is structured, incremental documentation that stays current without constant manual effort.

## Prerequisites

- **Node.js** (v18 or later)
- **git** — used to detect changed files and track baselines
- An AI agent CLI on your `PATH`: either [Claude Code](https://docs.anthropic.com/en/docs/claude-code) (`claude`) or [Codex](https://github.com/openai/codex) (`codex`)

## Installation

```sh
git clone <repo-url> && cd docmaint
npm install
npm run build
```

To make the `docmaint` command available globally:

```sh
npm link
```

After linking, you can run `docmaint` from any directory. Without linking, use `node <path-to>/dist/cli.js` instead.

## Getting started

Navigate to the repository you want to document and initialize:

```sh
docmaint init
```

This creates a `.docmaint/` directory containing your configuration, a local copy of the built-in skills and mixins, and a `memory/` folder for persistent context.

Preview what documentation work would happen:

```sh
docmaint plan
```

When you're ready, generate or update docs:

```sh
docmaint run
```

The agent writes Markdown files into the configured docs directory (default: `dmdocs/`).

## Commands

| Command | Purpose |
|---------|---------|
| `init` | Bootstrap `.docmaint/` with config, skills, mixins, and memory |
| `run` | Match changed files to skills and invoke the agent to write docs |
| `plan` | Preview what `run` would do without invoking the agent |
| `status` | Show the last baseline commit, how far ahead HEAD is, and which skills are ready |
| `ls` | List available skills and mixins |
| `add-repo <path>` | Add a repository to the config for multi-repo setups |
| `remove-repo <path>` | Remove a repository from the config |
| `refresh-skills` | Copy in newly added built-in skills and mixins without overwriting local edits |

### Shared options (`run` and `plan`)

| Flag | Description |
|------|-------------|
| `-s, --skill <name...>` | Run only the named skill(s) |
| `--since <commit>` | Override the baseline commit for change detection |
| `--docs-dir <path>` | Override the output directory |
| `-r, --repo <path...>` | Limit to specific repos in a multi-repo setup |

### `run`-only options

| Flag | Description |
|------|-------------|
| `--all` | Run a full documentation pass regardless of what changed |
| `--agent <cli>` | Override the agent CLI (e.g. `--agent codex`) |
| `--model <model>` | Override the model the agent uses |
| `--effort <level>` | Override the effort level for the run |

Run `docmaint <command> --help` for the full option list on any command.

## Configuration

`docmaint init` creates `.docmaint/config.yaml` with defaults:

```yaml
agent: claude
docs_dir: dmdocs/
repos:
  - path: .
```

- **`agent`** — which CLI to invoke (`claude` or `codex`).
- **`docs_dir`** — where generated Markdown is written, relative to the project root.
- **`repos`** — one or more repositories to document. Each entry has a `path` and an optional `name`.

### Multi-repo setup

To document several related repositories together:

```sh
docmaint add-repo ../api-server --name api
docmaint add-repo ../web-client --name web
```

Cross-repo skills can then produce documentation that spans multiple codebases.

## Skills and mixins

**Skills** are documentation tasks. Each skill has file patterns that determine when it should run. When your changes match a skill's patterns, `docmaint run` includes that skill in the agent's prompt. Built-in skills cover common documentation needs like README generation, architecture overviews, and pattern guides.

**Mixins** are reusable instruction fragments that skills can include to share common guidelines (like cross-referencing rules or code reference conventions).

Both live in `.docmaint/skills/` and `.docmaint/mixins/` after initialization. You can edit them to customize behavior, or add your own. Run `docmaint ls` to see what's available.

`refresh-skills` copies any new built-in skills or mixins added in newer versions of docmaint without overwriting your local changes. Use `refresh-skills --replace` to force-overwrite everything with the latest built-ins.

## Memory

The `.docmaint/memory/` directory holds YAML files that provide persistent context to the agent across runs. These files are included in every prompt, so they're useful for information the agent should always know — project conventions, key decisions, or domain-specific terminology.

You can create and edit memory files directly. They are plain YAML with no required schema.

## Typical workflow

```sh
# Make code changes, then:
docmaint status        # See how far ahead of the last doc run you are
docmaint plan          # Preview which skills would fire
docmaint run           # Generate/update documentation
```

For a complete first-time documentation pass on an existing codebase:

```sh
docmaint init
docmaint run --all
```

## Further reading

See [overview.md](overview.md) for the project's stack and structure, and [architecture.md](architecture.md) for the full component breakdown and data flow.
