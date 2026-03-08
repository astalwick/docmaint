# Test Guidelines

## Purpose

Tests exist to catch bugs. Not to document internal wiring, not to enforce string literals, not to prove that code was written.

## What to test

- **Behavior that matters.** If config is written to disk, can it be read back? If a skill file is parsed, does the frontmatter come out right? If the agent is invoked, is the command correct?
- **Integration over unit.** Prefer tests that exercise a real path through the code — write a file, read it back, check the result. A test that calls `loadConfig` on an actual temp directory is better than one that mocks the filesystem.
- **Edge cases that would cause real bugs.** Missing files, malformed yaml, empty directories.

## What NOT to test

- **String literals and labels.** Don't assert that a command's description is a specific sentence. Don't test that help text contains exact wording.
- **Internal implementation details.** Don't test that a function calls another function. Don't test the shape of intermediate data structures unless they're part of a file format or API contract.
- **Things the type system already enforces.** If TypeScript guarantees a field exists, don't write a test for it.
- **Wiring.** Don't test that commander registered a command with the right name. That's framework plumbing, not our logic.

## Style

- Use `tmp` directories for filesystem tests. Clean up after.
- Don't mock things you can use for real. If the test can hit the actual filesystem or run an actual function, do that.
- Keep tests short. If a test needs a paragraph of setup, the code under test might be too complicated.
