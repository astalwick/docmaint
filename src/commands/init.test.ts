import { Command } from "commander";
import { jest } from "@jest/globals";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const loadConfigMock = jest.fn();
const createDefaultConfigMock = jest.fn();
const createMultiRepoConfigMock = jest.fn();
const configDirMock = jest.fn();
const copyBuiltinSkillsMock = jest.fn();
const copyBuiltinMixinsMock = jest.fn();
const mockModule = (jest as typeof jest & {
  unstable_mockModule: (moduleName: string, factory: () => unknown) => void;
}).unstable_mockModule;

mockModule("../config.js", () => ({
  loadConfig: loadConfigMock,
  createDefaultConfig: createDefaultConfigMock,
  createMultiRepoConfig: createMultiRepoConfigMock,
  configDir: configDirMock,
}));

mockModule("../skills.js", () => ({
  copyBuiltinSkills: copyBuiltinSkillsMock,
}));

mockModule("../mixins.js", () => ({
  copyBuiltinMixins: copyBuiltinMixinsMock,
}));

mockModule("../memory.js", () => ({
  memoryDir: (root: string) => path.join(root, ".docmaint", "memory"),
}));

const { registerInitCommand } = await import("./init.js");

function makeTmpDir(): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-")));
}

let root = "";
let previousCwd = "";

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
  process.exitCode = undefined;

  root = makeTmpDir();
  previousCwd = process.cwd();
  process.chdir(root);

  loadConfigMock.mockReturnValue(null);
  configDirMock.mockReturnValue(".docmaint");
  copyBuiltinSkillsMock.mockReturnValue({ added: ["arch"], skipped: [], replaced: [] });
  copyBuiltinMixinsMock.mockReturnValue({ added: ["discovery"], skipped: [], replaced: [] });
});

afterEach(() => {
  process.exitCode = undefined;
  process.chdir(previousCwd);
  fs.rmSync(root, { recursive: true, force: true });
  jest.restoreAllMocks();
});

test("init creates default config when none exists", async () => {
  const program = new Command();
  registerInitCommand(program);

  await program.parseAsync(["node", "docmaint", "init"], { from: "node" });

  expect(createDefaultConfigMock).toHaveBeenCalledWith(root, undefined);
  expect(copyBuiltinSkillsMock).toHaveBeenCalledWith(root);
  expect(copyBuiltinMixinsMock).toHaveBeenCalledWith(root);
  expect(fs.existsSync(path.join(root, ".docmaint", "memory"))).toBe(true);
});

test("init creates multi-repo config with --repo flags", async () => {
  const program = new Command();
  registerInitCommand(program);

  await program.parseAsync(["node", "docmaint", "init", "--repo", "../api", "--repo", "../web"], { from: "node" });

  expect(createMultiRepoConfigMock).toHaveBeenCalledWith(root, ["../api", "../web"], undefined);
});

test("init skips config creation when config already exists", async () => {
  loadConfigMock.mockReturnValue({ agent: "claude", docs_dir: "dmdocs/", repos: [{ path: "." }] });
  const program = new Command();
  registerInitCommand(program);

  await program.parseAsync(["node", "docmaint", "init"], { from: "node" });

  expect(createDefaultConfigMock).not.toHaveBeenCalled();
  expect(createMultiRepoConfigMock).not.toHaveBeenCalled();
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining("Config already exists"));
});

test("init does not invoke any agent", async () => {
  const program = new Command();
  registerInitCommand(program);

  await program.parseAsync(["node", "docmaint", "init"], { from: "node" });

  // init should only do setup — no runPass, no agent invocation
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining("Run `docmaint run`"));
});

test("init reports added and existing skills/mixins", async () => {
  copyBuiltinSkillsMock.mockReturnValue({ added: ["arch"], skipped: ["deep-dive"], replaced: [] });
  copyBuiltinMixinsMock.mockReturnValue({ added: [], skipped: ["discovery"], replaced: [] });

  const program = new Command();
  registerInitCommand(program);

  await program.parseAsync(["node", "docmaint", "init"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("Skills added: arch");
  expect(console.log).toHaveBeenCalledWith("Skills already present: deep-dive");
  expect(console.log).toHaveBeenCalledWith("Mixins already present: discovery");
});

test("init passes --docs-dir to config creation", async () => {
  const program = new Command();
  registerInitCommand(program);

  await program.parseAsync(["node", "docmaint", "init", "--docs-dir", "custom-docs/"], { from: "node" });

  expect(createDefaultConfigMock).toHaveBeenCalledWith(root, "custom-docs/");
});
