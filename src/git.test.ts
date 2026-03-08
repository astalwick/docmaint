import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { countCommitsAhead, getChangedFiles, getCurrentCommit, resolveCommit } from "./git.js";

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

  test("resolveCommit accepts short hashes for existing commits", () => {
    fs.writeFileSync(path.join(tmp, "a.txt"), "hello");
    execSync("git add . && git commit -m first", { cwd: tmp });
    const first = getCurrentCommit(tmp);

    expect(resolveCommit(tmp, first.slice(0, 7))).toBe(first);
  });

  test("countCommitsAhead returns commit count from baseline to head", () => {
    fs.writeFileSync(path.join(tmp, "a.txt"), "hello");
    execSync("git add . && git commit -m first", { cwd: tmp });
    const first = getCurrentCommit(tmp);

    fs.writeFileSync(path.join(tmp, "b.txt"), "world");
    execSync("git add . && git commit -m second", { cwd: tmp });
    fs.writeFileSync(path.join(tmp, "c.txt"), "!", { encoding: "utf-8" });
    execSync("git add . && git commit -m third", { cwd: tmp });

    expect(countCommitsAhead(tmp, first, getCurrentCommit(tmp))).toBe(2);
  });
});
