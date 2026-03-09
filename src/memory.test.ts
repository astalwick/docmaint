import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { listMemoryFiles, loadMemoryFile, memoryDir } from "./memory.js";

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-"));
}

test("loadMemoryFile returns contents when the memory file exists", () => {
  const root = makeTmpDir();
  fs.mkdirSync(memoryDir(root), { recursive: true });
  fs.writeFileSync(path.join(memoryDir(root), "subsystems.yaml"), "items:\n  - name: auth\n");

  expect(loadMemoryFile(root, "subsystems")).toBe("items:\n  - name: auth\n");

  fs.rmSync(root, { recursive: true, force: true });
});

test("loadMemoryFile returns an empty string when the memory file is missing", () => {
  const root = makeTmpDir();

  expect(loadMemoryFile(root, "subsystems")).toBe("");

  fs.rmSync(root, { recursive: true, force: true });
});

test("listMemoryFiles lists yaml files in the memory directory", () => {
  const root = makeTmpDir();
  fs.mkdirSync(memoryDir(root), { recursive: true });
  fs.writeFileSync(path.join(memoryDir(root), "subsystems.yaml"), "");
  fs.writeFileSync(path.join(memoryDir(root), "patterns.yaml"), "");
  fs.writeFileSync(path.join(memoryDir(root), "notes.txt"), "");

  expect(listMemoryFiles(root).sort()).toEqual(["patterns", "subsystems"]);

  fs.rmSync(root, { recursive: true, force: true });
});
