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
const loadAllSkillsMock = jest.fn();
const projectSkillsDirMock = jest.fn();
const buildPromptMock = jest.fn();
const detectAgentBackendMock = jest.fn();
const invokeAgentMock = jest.fn();
const writeStateMock = jest.fn();
const getCurrentCommitMock = jest.fn();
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
  loadAllSkills: loadAllSkillsMock,
  projectSkillsDir: projectSkillsDirMock,
}));

mockModule("../mixins.js", () => ({
  copyBuiltinMixins: copyBuiltinMixinsMock,
}));

mockModule("../memory.js", () => ({
  memoryDir: (root: string) => path.join(root, ".docmaint", "memory"),
}));

mockModule("../agent.js", () => ({
  buildPrompt: buildPromptMock,
  detectAgentBackend: detectAgentBackendMock,
  invokeAgent: invokeAgentMock,
}));

mockModule("../state.js", () => ({
  writeState: writeStateMock,
}));

mockModule("../git.js", () => ({
  getCurrentCommit: getCurrentCommitMock,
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

  loadConfigMock.mockReturnValue({
    agent: "claude",
    docs_dir: "dmdocs/",
    repos: [{ path: "." }],
  });
  configDirMock.mockReturnValue(".docmaint");
  projectSkillsDirMock.mockReturnValue(".docmaint/skills");
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "skill-a", description: "Skill A", allowed_targets: [], output_mode: "create" },
      body: "# Skill",
    },
  ]);
  buildPromptMock.mockReturnValue("prompt");
  detectAgentBackendMock.mockReturnValue("codex");
  invokeAgentMock.mockImplementation(async () => ({ exitCode: 0 }));
  getCurrentCommitMock.mockReturnValue("abc123");
});

afterEach(() => {
  process.exitCode = undefined;
  process.chdir(previousCwd);
  fs.rmSync(root, { recursive: true, force: true });
  jest.restoreAllMocks();
});

test("init uses --agent over config agent", async () => {
  const program = new Command();
  registerInitCommand(program);

  await program.parseAsync(["node", "docmaint", "init", "--agent", "codex"], { from: "node" });

  expect(invokeAgentMock).toHaveBeenCalledWith(
    expect.objectContaining({ agent: "codex" }),
  );
  expect(detectAgentBackendMock).toHaveBeenCalledWith("codex");
});

test("init uses --docs-dir over config docs dir", async () => {
  const program = new Command();
  registerInitCommand(program);

  await program.parseAsync(["node", "docmaint", "init", "--docs-dir", "tmpdocs/"], { from: "node" });

  expect(buildPromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Skill" }),
    expect.any(String),
    expect.any(String),
    "tmpdocs/",
  );
});

test("init copies built-in mixins and creates the memory directory", async () => {
  const program = new Command();
  registerInitCommand(program);

  await program.parseAsync(["node", "docmaint", "init"], { from: "node" });

  expect(copyBuiltinMixinsMock).toHaveBeenCalledWith(root);
  expect(fs.existsSync(path.join(root, ".docmaint", "memory"))).toBe(true);
});
