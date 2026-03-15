# Overview

## What this is

`docmaint` is a TypeScript CLI for keeping repository documentation current with help from an external agent CLI. It stores repo-local configuration in `.docmaint/`, decides which documentation skills apply from git changes, builds a prompt from skills, mixins, and memory files, then runs an installed `claude` or `codex` executable to edit Markdown under the configured docs directory.

The core loop is small: `init` bootstraps `.docmaint/` and runs an initial pass, `status` and `diff` show what would happen from the last recorded commit, and `update` reruns only the skills whose `file_patterns` match changed files. See [architecture.md](architecture.md) for the fuller component breakdown.

## Stack

- Language: TypeScript on Node.js with ESM modules
- CLI framework: [`commander`](../package.json)
- Config and state format: YAML via [`js-yaml`](../package.json)
- Skill matching: [`picomatch`](../package.json)
- Agent stream parsing: [`stream-json`](../package.json)
- Tests: Jest with `ts-jest` in [`jest.config.ts`](../jest.config.ts)
- External tools: `git` and an installed agent CLI on `PATH`

## Project structure

- [`src/`](../src) is the runtime code.
- [`src/commands/`](../src/commands) holds the CLI entry points: `init`, `update`, `diff`, `status`, `ls`, and `refresh-skills`.
- [`skills/`](../skills) holds the built-in documentation workflows shipped with the tool.
- [`mixins/`](../mixins) holds reusable instruction fragments that skills can include.
- [`.docmaint/`](../.docmaint) is the repo-local working area that `init` creates: `config.yaml`, `state.yaml`, copied skills and mixins, and `memory/`.
- [`dmdocs/`](.) is the maintained docs output for this repo.
- [`dist/`](../dist) is generated build output from `npm run build`.
- [`docs/`](../docs) is product notes and planning material, not the main runtime path.

## Getting started

To work on the CLI itself:

1. Install dependencies:

   ```sh
   npm install
   ```

2. Build the CLI:

   ```sh
   npm run build
   ```

3. Explore the CLI locally:

   ```sh
   npm run dev -- --help
   ```

If you want to run `docmaint` against a repo, make sure `git` and either `claude` or `codex` are installed first. The default config created by [`createDefaultConfig()` in `src/config.ts`](../src/config.ts) uses `claude` and writes docs to `dmdocs/`.

4. Bootstrap docs for the current repo:

   ```sh
   npm run dev -- init
   ```

`init` creates `.docmaint/config.yaml` if needed, copies built-in skills and mixins into `.docmaint/`, creates `.docmaint/memory/`, runs the initial documentation pass, and records the current git commit in `.docmaint/state.yaml`.

After setup, the normal loop is:

```sh
npm run dev -- ls
npm run dev -- status
npm run dev -- diff
npm run dev -- update
```

`ls`, `status`, and `diff` are useful when you want to inspect skill selection without invoking the agent. `refresh-skills` copies in any newly added built-in skills without overwriting repo-local edits.

You can also run the built CLI directly after `npm run build`:

```sh
node dist/cli.js --help
```

## Testing

Run the automated test suite with:

```sh
npm test
```

Tests live alongside the source as `*.test.ts` files under [`src/`](../src). A separate compile check is:

```sh
npm run build
```

## Key entry points

- [`src/cli.ts`](../src/cli.ts) wires up the CLI surface.
- [`src/commands/init.ts`](../src/commands/init.ts) shows the first-run bootstrap flow.
- [`src/commands/update.ts`](../src/commands/update.ts) is the main incremental docs path.
- [`src/agent.ts`](../src/agent.ts) renders prompts and invokes the external agent backend.
- [`src/skills.ts`](../src/skills.ts) and [`src/mixins.ts`](../src/mixins.ts) load and match skill definitions.
- [`src/config.ts`](../src/config.ts), [`src/state.ts`](../src/state.ts), and [`src/git.ts`](../src/git.ts) define the repo-local config, run state, and git integration.
