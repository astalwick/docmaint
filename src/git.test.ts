import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getCurrentCommit, getChangedFiles } from "./git.js";

test("getCurrentCommit returns a 40-char hex hash", () => {
  const commit = getCurrentCommit(process.cwd());
  expect(commit).toMatch(/^[0-9a-f]{40}$/);
});

describe("getChangedFiles", () => {
  let tmp: string;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-git-test-"));
    execSync("git init", { cwd: tmp });
    execSync("git config user.email test@test.com", { cwd: tmp });
    execSync("git config user.name Test", { cwd: tmp });
  });

  afterEach(() => {
    fs.rmSync(tmp, { recursive: true });
  });

  test("returns changed files between commits", () => {
    fs.writeFileSync(path.join(tmp, "a.txt"), "hello");
    execSync("git add . && git commit -m first", { cwd: tmp });
    const first = getCurrentCommit(tmp);

    fs.writeFileSync(path.join(tmp, "b.txt"), "world");
    fs.writeFileSync(path.join(tmp, "c.txt"), "!");
    execSync("git add . && git commit -m second", { cwd: tmp });

    const changed = getChangedFiles(tmp, first);
    expect(changed.sort()).toEqual(["b.txt", "c.txt"]);
  });

  test("returns empty array when nothing changed", () => {
    fs.writeFileSync(path.join(tmp, "a.txt"), "hello");
    execSync("git add . && git commit -m first", { cwd: tmp });
    const first = getCurrentCommit(tmp);

    const changed = getChangedFiles(tmp, first);
    expect(changed).toEqual([]);
  });
});
