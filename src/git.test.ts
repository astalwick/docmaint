import { getCurrentCommit } from "./git.js";

test("getCurrentCommit returns a 40-char hex hash", () => {
  const commit = getCurrentCommit(process.cwd());
  expect(commit).toMatch(/^[0-9a-f]{40}$/);
});
