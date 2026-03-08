import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig, createDefaultConfig, createMultiRepoConfig, configPath, configDir } from "./config.js";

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

test("createMultiRepoConfig writes resolved repo paths with derived names", () => {
  const root = makeTmpDir();
  const firstRepo = path.join(root, "..", "service-a");
  const secondRepo = path.join(root, "..", "service-b");

  const config = createMultiRepoConfig(root, [firstRepo, secondRepo]);

  expect(config.repos).toEqual([
    { path: path.resolve(root, firstRepo), name: "service-a" },
    { path: path.resolve(root, secondRepo), name: "service-b" },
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
