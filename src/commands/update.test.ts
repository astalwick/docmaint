import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import { jest } from "@jest/globals";

const loadConfigMock = jest.fn();
const loadAllSkillsMock = jest.fn();
const matchSkillsMock = jest.fn();
const projectSkillsDirMock = jest.fn();
const buildUpdatePromptMock = jest.fn();
const detectAgentBackendMock = jest.fn();
const invokeAgentMock = jest.fn();
const loadStateMock = jest.fn();
const writeStateMock = jest.fn();
const getCurrentCommitMock = jest.fn();
const getChangedFilesMock = jest.fn();
const mockModule = (jest as typeof jest & {
  unstable_mockModule: (moduleName: string, factory: () => unknown) => void;
}).unstable_mockModule;

mockModule("../config.js", () => ({
  loadConfig: loadConfigMock,
}));

mockModule("../skills.js", () => ({
  loadAllSkills: loadAllSkillsMock,
  matchSkills: matchSkillsMock,
  projectSkillsDir: projectSkillsDirMock,
}));

mockModule("../agent.js", () => ({
  buildUpdatePrompt: buildUpdatePromptMock,
  detectAgentBackend: detectAgentBackendMock,
  invokeAgent: invokeAgentMock,
}));

mockModule("../state.js", () => ({
  loadState: loadStateMock,
  writeState: writeStateMock,
}));

mockModule("../git.js", () => ({
  getCurrentCommit: getCurrentCommitMock,
  getChangedFiles: getChangedFilesMock,
}));

const { registerUpdateCommand } = await import("./update.js");

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-"));
}

let root = "";
let previousCwd = "";

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});

  root = makeTmpDir();
  previousCwd = process.cwd();
  process.chdir(root);
  fs.mkdirSync(path.join(root, ".docmaint", "skills"), { recursive: true });

  loadStateMock.mockReturnValue({
    last_run: {
      timestamp: "2026-03-08T00:00:00.000Z",
      repos: { ".": { commit: "abc123" } },
      skills_run: [],
    },
  });
  loadConfigMock.mockReturnValue({
    agent: "claude",
    docs_dir: "dmdocs/",
    repos: [{ path: "." }],
  });
  projectSkillsDirMock.mockReturnValue(path.join(root, ".docmaint", "skills"));
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "repo-summary" },
      body: "# Skill",
    },
  ]);
  matchSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "repo-summary" },
      body: "# Skill",
    },
  ]);
  buildUpdatePromptMock.mockReturnValue("prompt");
  detectAgentBackendMock.mockReturnValue("codex");
  invokeAgentMock.mockImplementation(async () => ({ exitCode: 0 }));
  getCurrentCommitMock.mockReturnValue("def456");
  getChangedFilesMock.mockReturnValue(["src/cli.ts"]);
});

afterEach(() => {
  process.chdir(previousCwd);
  fs.rmSync(root, { recursive: true, force: true });
  jest.restoreAllMocks();
});

test("update uses --agent over config agent", async () => {
  const program = new Command();
  registerUpdateCommand(program);

  await program.parseAsync(["node", "docmaint", "update", "--agent", "codex"], { from: "node" });

  expect(invokeAgentMock).toHaveBeenCalledWith(
    expect.objectContaining({ agent: "codex" }),
  );
  expect(detectAgentBackendMock).toHaveBeenCalledWith("codex");
});
