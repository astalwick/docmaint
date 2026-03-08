import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadState, writeState, type State } from "./state.js";

function makeTmpDir(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-"));
  fs.mkdirSync(path.join(tmp, ".docmaint"), { recursive: true });
  return tmp;
}

const sampleState: State = {
  last_run: {
    timestamp: "2026-03-08T12:00:00.000Z",
    repos: { ".": { commit: "abc123f" } },
    skills_run: ["everything"],
  },
};

test("writeState and loadState round-trip", () => {
  const root = makeTmpDir();
  writeState(root, sampleState);
  const loaded = loadState(root);

  expect(loaded).toEqual(sampleState);

  fs.rmSync(root, { recursive: true });
});

test("loadState returns null when no state file exists", () => {
  const root = makeTmpDir();
  expect(loadState(root)).toBeNull();
  fs.rmSync(root, { recursive: true });
});
