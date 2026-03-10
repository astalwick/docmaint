# Agent Guidelines

## Code philosophy

This codebase should be simple enough that someone can read any file and immediately understand what it does. Write code like you're writing for a friend who will maintain it after you.

- **No abstractions until the third use.** Don't create a helper, util, or base class until you've written the same thing three times. Three similar lines are better than a premature abstraction.
- **No defensive coding against impossible states.** If config was just loaded from disk successfully, don't null-check it on the next line. Trust the code you just wrote.
- **No enterprise patterns.** No dependency injection, no factory functions, no service layers, no "manager" classes. A function that does a thing is fine.
- **Flat over nested.** A file with five exported functions beats a class hierarchy. A switch statement beats a strategy pattern.
- **Short files.** If a file is getting long, split it by domain, not by architectural layer. `config.ts` and `skills.ts` — not `services/ConfigService.ts` and `repositories/ConfigRepository.ts`.
- **Obvious names.** `loadConfig`, `invokeAgent`, `listSkills`. Not `ConfigurationManager.getInstance().resolve()`.
- **Dependencies are fine if they earn their keep.** Don't reimplement yaml parsing or CLI arg handling. But don't pull in a library for something a ten-line function handles.
- **No speculative generality.** Don't build for hypothetical future requirements. When multi-repo arrives, we'll adapt the code then. The only concession is keeping data shapes extensible (e.g. `repos` is an array even in single-repo mode).

The aspiration: someone reads `src/commands/init.ts` and thinks "oh, that's all it does?" Yes. That's all it does.

## Tests

Before writing or modifying any test, read `TESTS.md`. It describes what we test and — more importantly — what we don't.

## General

- Don't add comments, docstrings, or type annotations to code you didn't change.
- Don't refactor surrounding code when fixing a bug or adding a feature.
- Don't add error handling for conditions that can't happen.
- Prefer editing existing files over creating new ones.

## New Architecture

- When you're thinking about how to implement a feature, it's important to back up a step and think about what already exists. Ask yourself: can we leverage a system or systems that are already built? Is there a 'docmaint' way of doing this? It is far preferable to think of docmaint architecture as building blocks that can be composed to do things (by us or by users), as opposed to building new code for every new feature.
