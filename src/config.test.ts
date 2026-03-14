import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig, createDefaultConfig, createMultiRepoConfig, configPath, configDir, addRepo, removeRepo } from "./config.js";

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-"));
}

test("createDefaultConfig writes a config that loadConfig reads back", () => {
  const root = makeTmpDir();
  const written = createDefaultConfig(root);
  const loaded = loadConfig(root);

  expect(loaded).toEqual(written);
  expect(loaded!.agent).toBe("claude");
  expect(loaded!.docs_dir).toBe("dmdocs/");
  expect(loaded!.repos).toEqual([{ path: "." }]);

  fs.rmSync(root, { recursive: true });
});

test("loadConfig returns null when no config exists", () => {
  const root = makeTmpDir();
  expect(loadConfig(root)).toBeNull();
  fs.rmSync(root, { recursive: true });
});

test("createDefaultConfig writes valid yaml to disk", () => {
  const root = makeTmpDir();
  createDefaultConfig(root);

  const raw = fs.readFileSync(configPath(root), "utf-8");
  expect(raw).toContain("agent:");
  expect(raw).toContain("docs_dir:");

  fs.rmSync(root, { recursive: true });
});

test("createMultiRepoConfig stores relative paths with derived names", () => {
  const root = makeTmpDir();

  const config = createMultiRepoConfig(root, ["../service-a", "../service-b"]);

  expect(config.repos).toEqual([
    { path: "../service-a", name: "service-a" },
    { path: "../service-b", name: "service-b" },
  ]);
  expect(loadConfig(root)?.repos).toEqual(config.repos);

  fs.rmSync(root, { recursive: true });
});

test("loadConfig throws on invalid config", () => {
  const root = makeTmpDir();
  fs.mkdirSync(configDir(root), { recursive: true });
  fs.writeFileSync(configPath(root), "something_wrong: true\n");

  expect(() => loadConfig(root)).toThrow("must have agent, docs_dir, and repos");

  fs.rmSync(root, { recursive: true });
});

test("createDefaultConfig accepts optional docsDir", () => {
  const root = makeTmpDir();
  const config = createDefaultConfig(root, "custom-docs/");

  expect(config.docs_dir).toBe("custom-docs/");
  expect(loadConfig(root)?.docs_dir).toBe("custom-docs/");

  fs.rmSync(root, { recursive: true });
});

test("addRepo appends a repo to existing config", () => {
  const root = makeTmpDir();
  createDefaultConfig(root);

  const config = addRepo(root, "../api", "api-service");

  expect(config.repos).toHaveLength(2);
  expect(config.repos[1]).toEqual({ path: "../api", name: "api-service" });
  expect(loadConfig(root)?.repos).toHaveLength(2);

  fs.rmSync(root, { recursive: true });
});

test("addRepo defaults name to directory basename", () => {
  const root = makeTmpDir();
  createDefaultConfig(root);

  const config = addRepo(root, "../my-service");

  expect(config.repos[1].name).toBe("my-service");

  fs.rmSync(root, { recursive: true });
});

test("addRepo throws when repo already exists", () => {
  const root = makeTmpDir();
  createDefaultConfig(root);
  addRepo(root, "../api");

  expect(() => addRepo(root, "../api")).toThrow("already in config");

  fs.rmSync(root, { recursive: true });
});

test("removeRepo removes a repo from config", () => {
  const root = makeTmpDir();
  createDefaultConfig(root);
  addRepo(root, "../api");

  const config = removeRepo(root, "../api");

  expect(config.repos).toHaveLength(1);
  expect(config.repos[0].path).toBe(".");

  fs.rmSync(root, { recursive: true });
});

test("removeRepo throws when repo not found", () => {
  const root = makeTmpDir();
  createDefaultConfig(root);

  expect(() => removeRepo(root, "../nonexistent")).toThrow("not found in config");

  fs.rmSync(root, { recursive: true });
});
