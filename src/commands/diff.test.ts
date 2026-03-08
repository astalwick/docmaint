import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import { jest } from "@jest/globals";

const loadConfigMock = jest.fn();
const loadStateMock = jest.fn();
const explainSkillMatchesMock = jest.fn();
const loadAllSkillsMock = jest.fn();
const projectSkillsDirMock = jest.fn();
const getChangedFilesMock = jest.fn();
const getCurrentCommitMock = jest.fn();
const resolveCommitMock = jest.fn();
const mockModule = (jest as typeof jest & {
  unstable_mockModule: (moduleName: string, factory: () => unknown) => void;
}).unstable_mockModule;

mockModule("../config.js", () => ({
  loadConfig: loadConfigMock,
}));

mockModule("../state.js", () => ({
  loadState: loadStateMock,
}));

mockModule("../skills.js", () => ({
  explainSkillMatches: explainSkillMatchesMock,
  loadAllSkills: loadAllSkillsMock,
  projectSkillsDir: projectSkillsDirMock,
}));

mockModule("../git.js", () => ({
  getChangedFiles: getChangedFilesMock,
  getCurrentCommit: getCurrentCommitMock,
  resolveCommit: resolveCommitMock,
}));

const { registerDiffCommand } = await import("./diff.js");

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

  loadConfigMock.mockReturnValue({
    agent: "claude",
    docs_dir: "dmdocs/",
    repos: [{ path: "." }],
  });
  loadStateMock.mockReturnValue({
    last_run: {
      timestamp: "2026-03-08T00:00:00.000Z",
      repos: { ".": { commit: "abc123" } },
      skills_run: [],
    },
  });
  projectSkillsDirMock.mockReturnValue(path.join(root, ".docmaint", "skills"));
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "skill-a", allowed_targets: ["dmdocs/overview.md"], file_patterns: ["src/**"] },
      body: "# Skill",
    },
  ]);
  getChangedFilesMock.mockReturnValue(["src/cli.ts"]);
  getCurrentCommitMock.mockReturnValue("def456");
  resolveCommitMock.mockReturnValue("abc123-resolved");
});

afterEach(() => {
  process.chdir(previousCwd);
  fs.rmSync(root, { recursive: true, force: true });
  jest.restoreAllMocks();
});

test("diff shows matched skills with file and target details", async () => {
  const program = new Command();
  registerDiffCommand(program);
  explainSkillMatchesMock.mockReturnValue([
    {
      skill: {
        frontmatter: { name: "skill-a", allowed_targets: ["dmdocs/overview.md"] },
        body: "# Skill",
      },
      matchedFiles: ["src/cli.ts"],
      matchedPatterns: ["src/**"],
    },
  ]);

  await program.parseAsync(["node", "docmaint", "diff"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("  Matched skills:");
  expect(console.log).toHaveBeenCalledWith("    - skill-a");
  expect(console.log).toHaveBeenCalledWith("      files: src/cli.ts");
  expect(console.log).toHaveBeenCalledWith("      file_patterns: src/**");
  expect(console.log).toHaveBeenCalledWith("      targets: dmdocs/overview.md");
});

test("diff is explicit when nothing matches", async () => {
  const program = new Command();
  registerDiffCommand(program);
  getChangedFilesMock.mockReturnValue(["README.md"]);
  explainSkillMatchesMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "diff"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("  No skills matched the changed files.");
});

test("diff reports on-demand-only skills with no file_patterns", async () => {
  const program = new Command();
  registerDiffCommand(program);
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "manual-skill", allowed_targets: ["dmdocs/manual.md"] },
      body: "# Manual",
    },
  ]);
  explainSkillMatchesMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "diff"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("  On-demand only skills (no file_patterns): manual-skill");
});

test("diff exits early when no skills are available", async () => {
  const program = new Command();
  registerDiffCommand(program);
  loadAllSkillsMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "diff"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("No skills found. Run `docmaint init` or `docmaint refresh-skills`.");
});
