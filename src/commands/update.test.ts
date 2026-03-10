import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import { jest } from "@jest/globals";

const loadConfigMock = jest.fn();
const loadAllSkillsMock = jest.fn();
const matchSkillsMock = jest.fn();
const projectSkillsDirMock = jest.fn();
const buildCrossRepoUpdatePromptMock = jest.fn();
const buildUpdatePromptMock = jest.fn();
const detectAgentBackendMock = jest.fn();
const runPassMock = jest.fn();
const runAfterPassesMock = jest.fn();
const loadStateMock = jest.fn();
const writeStateMock = jest.fn();
const getChangedFilesMock = jest.fn();
const getCurrentCommitMock = jest.fn();
const resolveCommitMock = jest.fn();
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
  buildCrossRepoUpdatePrompt: buildCrossRepoUpdatePromptMock,
  buildUpdatePrompt: buildUpdatePromptMock,
  detectAgentBackend: detectAgentBackendMock,
}));

mockModule("../pass.js", () => ({
  runPass: runPassMock,
  runAfterPasses: runAfterPassesMock,
}));

mockModule("../state.js", () => ({
  loadState: loadStateMock,
  writeState: writeStateMock,
}));

mockModule("../git.js", () => ({
  getChangedFiles: getChangedFilesMock,
  getCurrentCommit: getCurrentCommitMock,
  resolveCommit: resolveCommitMock,
}));

const { registerUpdateCommand } = await import("./update.js");

function makeTmpDir(): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-")));
}

let root = "";
let previousCwd = "";

beforeEach(() => {
  jest.resetAllMocks();
  process.exitCode = undefined;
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
      frontmatter: { name: "skill-a", allowed_targets: [] },
      body: "# Skill",
    },
  ]);
  buildCrossRepoUpdatePromptMock.mockReturnValue("cross-repo-prompt");
  buildUpdatePromptMock.mockReturnValue("prompt");
  detectAgentBackendMock.mockReturnValue("codex");
  runPassMock.mockImplementation(async () => ({ exitCode: 0, touchedFiles: [] }));
  runAfterPassesMock.mockImplementation(async () => true);
  getChangedFilesMock.mockReturnValue(["src/cli.ts"]);
  getCurrentCommitMock.mockReturnValue("def456");
  resolveCommitMock.mockReturnValue("abc123-resolved");
  matchSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "skill-a", allowed_targets: [] },
      body: "# Skill",
    },
  ]);
});

afterEach(() => {
  process.exitCode = undefined;
  process.chdir(previousCwd);
  fs.rmSync(root, { recursive: true, force: true });
  jest.restoreAllMocks();
});

test("update uses --agent over config agent", async () => {
  const program = new Command();
  registerUpdateCommand(program);

  await program.parseAsync(["node", "docmaint", "update", "--agent", "codex"], { from: "node" });

  expect(runPassMock).toHaveBeenCalledWith(
    expect.objectContaining({ agent: "codex" }),
  );
  expect(detectAgentBackendMock).toHaveBeenCalledWith("codex");
});

test("update uses --docs-dir over config docs dir", async () => {
  const program = new Command();
  registerUpdateCommand(program);

  await program.parseAsync(["node", "docmaint", "update", "--docs-dir", "tmpdocs/"], { from: "node" });

  expect(getChangedFilesMock).toHaveBeenCalledWith(path.resolve(process.cwd(), "."), "abc123-resolved");
  expect(buildUpdatePromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Skill" }),
    expect.any(String),
    path.resolve(process.cwd(), "."),
    "tmpdocs/",
    ["src/cli.ts"],
  );
});

test("update uses --since when there is no prior state", async () => {
  const program = new Command();
  registerUpdateCommand(program);
  loadStateMock.mockReturnValue(null);

  await program.parseAsync(["node", "docmaint", "update", "--since", "HEAD~1"], { from: "node" });

  expect(resolveCommitMock).toHaveBeenCalledWith(path.resolve(process.cwd(), "."), "HEAD~1");
  expect(getChangedFilesMock).toHaveBeenCalledWith(path.resolve(process.cwd(), "."), "abc123-resolved");
});

test("update fails before invoking the agent when --since is invalid", async () => {
  const program = new Command();
  registerUpdateCommand(program);
  resolveCommitMock.mockImplementation(() => {
    throw new Error("bad commit");
  });

  await program.parseAsync(["node", "docmaint", "update", "--since", "missing"], { from: "node" });

  expect(runPassMock).not.toHaveBeenCalled();
  expect(writeStateMock).not.toHaveBeenCalled();
  expect(console.error).toHaveBeenCalledWith("Repo .: baseline commit missing is not available.");
});

test("update exits early when no skills are available", async () => {
  const program = new Command();
  registerUpdateCommand(program);
  loadAllSkillsMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "update"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("No skills found. Run `docmaint init` or `docmaint refresh-skills`.");
  expect(runPassMock).not.toHaveBeenCalled();
  expect(writeStateMock).not.toHaveBeenCalled();
});

test("update sets non-zero exit code when a skill fails", async () => {
  const program = new Command();
  registerUpdateCommand(program);
  runPassMock.mockImplementation(async () => ({ exitCode: 2, touchedFiles: [] }));

  await program.parseAsync(["node", "docmaint", "update"], { from: "node" });

  expect(process.exitCode).toBe(1);
});

test("update --repos filters to named repos", async () => {
  const program = new Command();
  registerUpdateCommand(program);
  loadConfigMock.mockReturnValue({
    agent: "claude",
    docs_dir: "dmdocs/",
    repos: [{ path: "apps/gateway", name: "gateway" }, { path: "apps/billing", name: "billing" }],
  });
  loadStateMock.mockReturnValue({
    last_run: {
      timestamp: "2026-03-08T00:00:00.000Z",
      repos: {
        "apps/gateway": { commit: "gateway-base" },
        "apps/billing": { commit: "billing-base" },
      },
      skills_run: [],
    },
  });
  resolveCommitMock.mockReturnValue("resolved");
  getCurrentCommitMock.mockReturnValue("head");

  await program.parseAsync(["node", "docmaint", "update", "--repos", "apps/gateway"], { from: "node" });

  expect(resolveCommitMock).toHaveBeenCalledTimes(1);
  expect(resolveCommitMock).toHaveBeenCalledWith(path.resolve(root, "apps/gateway"), "gateway-base");
});

test("update runs matching cross-repo skills once with grouped changed files", async () => {
  const program = new Command();
  registerUpdateCommand(program);
  loadConfigMock.mockReturnValue({
    agent: "claude",
    docs_dir: "dmdocs/",
    repos: [{ path: "apps/gateway", name: "gateway" }, { path: "apps/billing", name: "billing" }],
  });
  loadStateMock.mockReturnValue({
    last_run: {
      timestamp: "2026-03-08T00:00:00.000Z",
      repos: {
        "apps/gateway": { commit: "gateway-base" },
        "apps/billing": { commit: "billing-base" },
      },
      skills_run: [],
    },
  });
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "repo-skill", allowed_targets: [], scope: "repo", file_patterns: ["src/**"] },
      body: "# Repo",
    },
    {
      frontmatter: {
        name: "cross-skill",
        allowed_targets: [],
        scope: "cross_repo",
        file_patterns: ["services/**"],
      },
      body: "# Cross",
    },
  ]);
  resolveCommitMock.mockImplementation((repoPath, baseline) => `${path.basename(repoPath as string)}-${baseline as string}`);
  getCurrentCommitMock.mockImplementation((repoPath) => `${path.basename(repoPath as string)}-head`);
  getChangedFilesMock.mockImplementation((repoPath) => {
    if ((repoPath as string).endsWith("gateway")) return ["src/routes/orders.ts"];
    return ["services/invoices.ts"];
  });
  matchSkillsMock.mockImplementation((skills, changedFiles) => {
    return (skills as Array<{ frontmatter: { scope?: string } }>).filter((skill) => {
      if (skill.frontmatter.scope === "cross_repo") return (changedFiles as string[]).includes("services/invoices.ts");
      return (changedFiles as string[]).includes("src/routes/orders.ts");
    });
  });

  await program.parseAsync(["node", "docmaint", "update"], { from: "node" });

  expect(buildUpdatePromptMock).toHaveBeenCalledTimes(1);
  expect(buildCrossRepoUpdatePromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Cross" }),
    [
      { name: "gateway", path: path.resolve(root, "apps/gateway") },
      { name: "billing", path: path.resolve(root, "apps/billing") },
    ],
    "dmdocs/",
    {
      gateway: ["src/routes/orders.ts"],
      billing: ["services/invoices.ts"],
    },
  );
  expect(runPassMock).toHaveBeenLastCalledWith(
    expect.objectContaining({ prompt: "cross-repo-prompt", workingDir: root }),
  );
});
