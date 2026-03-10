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
const buildCrossRepoPromptMock = jest.fn();
const buildPromptMock = jest.fn();
const detectAgentBackendMock = jest.fn();
const runPassMock = jest.fn();
const runAfterPassesMock = jest.fn();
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
  buildCrossRepoPrompt: buildCrossRepoPromptMock,
  buildPrompt: buildPromptMock,
  detectAgentBackend: detectAgentBackendMock,
}));

mockModule("../pass.js", () => ({
  runPass: runPassMock,
  runAfterPasses: runAfterPassesMock,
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
  buildCrossRepoPromptMock.mockReturnValue("cross-repo-prompt");
  buildPromptMock.mockReturnValue("prompt");
  detectAgentBackendMock.mockReturnValue("codex");
  runPassMock.mockImplementation(async () => ({ exitCode: 0, touchedFiles: [] }));
  runAfterPassesMock.mockImplementation(async () => true);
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

  expect(runPassMock).toHaveBeenCalledWith(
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

test("init runs cross-repo skills once from the root after repo skills", async () => {
  const program = new Command();
  registerInitCommand(program);
  loadConfigMock.mockReturnValue({
    agent: "claude",
    docs_dir: "dmdocs/",
    repos: [{ path: "apps/gateway", name: "gateway" }, { path: "apps/billing", name: "billing" }],
  });
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "repo-skill", description: "Repo skill", allowed_targets: [], output_mode: "create", scope: "repo" },
      body: "# Repo",
    },
    {
      frontmatter: {
        name: "cross-skill",
        description: "Cross repo skill",
        allowed_targets: [],
        output_mode: "create",
        scope: "cross_repo",
      },
      body: "# Cross",
    },
  ]);

  await program.parseAsync(["node", "docmaint", "init"], { from: "node" });

  expect(buildPromptMock).toHaveBeenCalledTimes(2);
  expect(buildCrossRepoPromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Cross" }),
    [
      { name: "gateway", path: path.resolve(root, "apps/gateway") },
      { name: "billing", path: path.resolve(root, "apps/billing") },
    ],
    "dmdocs/",
  );
  expect(runPassMock).toHaveBeenLastCalledWith(
    expect.objectContaining({ prompt: "cross-repo-prompt", workingDir: root }),
  );
});

test("init excludes after_only skills from default run but includes them with --skill", async () => {
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "arch", description: "Architecture", scope: "repo" },
      body: "# Arch",
    },
    {
      frontmatter: { name: "review", description: "Review", after_only: true, scope: "repo" },
      body: "# Review",
    },
  ]);
  buildPromptMock.mockReturnValue("prompt");

  // Default run: only arch runs
  const program1 = new Command();
  registerInitCommand(program1);
  await program1.parseAsync(["node", "docmaint", "init"], { from: "node" });
  expect(buildPromptMock).toHaveBeenCalledTimes(1);
  expect(buildPromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Arch" }),
    expect.any(String),
    expect.any(String),
    expect.any(String),
  );

  buildPromptMock.mockClear();
  runPassMock.mockClear();

  // --skill review: review runs
  const program2 = new Command();
  registerInitCommand(program2);
  await program2.parseAsync(["node", "docmaint", "init", "--skill", "review"], { from: "node" });
  expect(buildPromptMock).toHaveBeenCalledTimes(1);
  expect(buildPromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Review" }),
    expect.any(String),
    expect.any(String),
    expect.any(String),
  );
});

test("init treats skill as failed when a post-pass fails", async () => {
  const program = new Command();
  registerInitCommand(program);
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "arch", description: "Architecture", scope: "repo" },
      body: "# Arch",
    },
  ]);
  buildPromptMock.mockReturnValue("prompt");
  runPassMock.mockImplementation(async () => ({ exitCode: 0, touchedFiles: ["arch.md"] }));
  runAfterPassesMock.mockImplementation(async () => false);

  await program.parseAsync(["node", "docmaint", "init"], { from: "node" });

  expect(process.exitCode).toBe(1);
  expect(writeStateMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({
      last_run: expect.objectContaining({ skills_run: [] }),
    }),
  );
});
