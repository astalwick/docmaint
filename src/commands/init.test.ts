import { Command } from "commander";
import { jest } from "@jest/globals";

const loadConfigMock = jest.fn();
const createDefaultConfigMock = jest.fn();
const createMultiRepoConfigMock = jest.fn();
const configDirMock = jest.fn();
const copyBuiltinSkillsMock = jest.fn();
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

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});

  loadConfigMock.mockReturnValue({
    agent: "claude",
    docs_dir: "dmdocs/",
    repos: [{ path: "." }],
  });
  configDirMock.mockReturnValue(".docmaint");
  projectSkillsDirMock.mockReturnValue(".docmaint/skills");
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "skill-a" },
      body: "# Skill",
    },
  ]);
  buildPromptMock.mockReturnValue("prompt");
  detectAgentBackendMock.mockReturnValue("codex");
  invokeAgentMock.mockImplementation(async () => ({ exitCode: 0 }));
  getCurrentCommitMock.mockReturnValue("abc123");
});

afterEach(() => {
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

  expect(buildPromptMock).toHaveBeenCalledWith("# Skill", expect.any(String), expect.any(String), "tmpdocs/");
});
