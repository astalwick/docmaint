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

const matchSkillsMock = jest.fn();

mockModule("../skills.js", () => ({
  explainSkillMatches: explainSkillMatchesMock,
  loadAllSkills: loadAllSkillsMock,
  matchSkills: matchSkillsMock,
  projectSkillsDir: projectSkillsDirMock,
}));

mockModule("../git.js", () => ({
  getChangedFiles: getChangedFilesMock,
  getCurrentCommit: getCurrentCommitMock,
  resolveCommit: resolveCommitMock,
}));

const { registerPlanCommand } = await import("./plan.js");

function makeTmpDir(): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-")));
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

test("plan shows matched skills with file and target details", async () => {
  const program = new Command();
  registerPlanCommand(program);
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

  await program.parseAsync(["node", "docmaint", "plan"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("  Matched skills:");
  expect(console.log).toHaveBeenCalledWith("    - skill-a");
  expect(console.log).toHaveBeenCalledWith("      files: src/cli.ts");
  expect(console.log).toHaveBeenCalledWith("      file_patterns: src/**");
  expect(console.log).toHaveBeenCalledWith("      targets: dmdocs/overview.md");
});

test("plan is explicit when nothing matches", async () => {
  const program = new Command();
  registerPlanCommand(program);
  getChangedFilesMock.mockReturnValue(["README.md"]);
  explainSkillMatchesMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "plan"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("  No skills matched the changed files.");
});

test("plan reports on-demand-only skills with no file_patterns", async () => {
  const program = new Command();
  registerPlanCommand(program);
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "manual-skill", allowed_targets: ["dmdocs/manual.md"] },
      body: "# Manual",
    },
  ]);
  explainSkillMatchesMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "plan"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("  On-demand only skills (no file_patterns): manual-skill");
});

test("plan exits early when no skills are available", async () => {
  const program = new Command();
  registerPlanCommand(program);
  loadAllSkillsMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "plan"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("No skills found. Run `docmaint init` or `docmaint refresh-skills`.");
});

test("plan --skill shows skills as unconditional without needing state", async () => {
  const program = new Command();
  registerPlanCommand(program);
  loadStateMock.mockReturnValue(null);

  await program.parseAsync(["node", "docmaint", "plan", "--skill", "skill-a"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith(expect.stringContaining("Skills to run (via --skill)"));
  // Should not require state
  expect(console.log).not.toHaveBeenCalledWith(expect.stringContaining("No previous run found"));
});

test("plan shows final skills after matched repo skills", async () => {
  const program = new Command();
  registerPlanCommand(program);
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "skill-a", allowed_targets: ["dmdocs/overview.md"], file_patterns: ["src/**"], scope: "repo" },
      body: "# Skill",
    },
    {
      frontmatter: { name: "docs-index", allowed_targets: ["dmdocs/CONTENTS.md"], final: true, scope: "repo" },
      body: "# Index",
    },
  ]);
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

  await program.parseAsync(["node", "docmaint", "plan"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("  Final skills: docs-index");
});

test("plan --skill shows final skills separately", async () => {
  const program = new Command();
  registerPlanCommand(program);
  loadStateMock.mockReturnValue(null);
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "docs-index", allowed_targets: ["dmdocs/CONTENTS.md"], final: true, scope: "repo" },
      body: "# Index",
    },
  ]);

  await program.parseAsync(["node", "docmaint", "plan", "--skill", "docs-index"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith(expect.stringContaining("Final skills to run (via --skill): docs-index"));
});

test("plan --skill rejects unknown skill names", async () => {
  const program = new Command();
  registerPlanCommand(program);

  await program.parseAsync(["node", "docmaint", "plan", "--skill", "nonexistent"], { from: "node" });

  expect(console.error).toHaveBeenCalledWith("Unknown skill(s): nonexistent");
  expect(process.exitCode).toBe(1);
});

test("plan --repo filters to named repos", async () => {
  const program = new Command();
  registerPlanCommand(program);
  loadConfigMock.mockReturnValue({
    agent: "claude",
    docs_dir: "dmdocs/",
    repos: [{ path: "apps/gateway", name: "gateway" }, { path: "apps/billing", name: "billing" }],
  });
  loadStateMock.mockReturnValue({
    last_run: {
      timestamp: "2026-03-08T00:00:00.000Z",
      repos: {
        "apps/gateway": { commit: "gw-base" },
        "apps/billing": { commit: "bill-base" },
      },
      skills_run: [],
    },
  });
  explainSkillMatchesMock.mockReturnValue([]);
  resolveCommitMock.mockReturnValue("resolved");
  getCurrentCommitMock.mockReturnValue("head");

  await program.parseAsync(["node", "docmaint", "plan", "--repo", "apps/billing"], { from: "node" });

  expect(resolveCommitMock).toHaveBeenCalledTimes(1);
  expect(resolveCommitMock).toHaveBeenCalledWith(path.resolve(root, "apps/billing"), "bill-base");
});

test("plan shows cross-repo skills that would match", async () => {
  const program = new Command();
  registerPlanCommand(program);
  loadConfigMock.mockReturnValue({
    agent: "claude",
    docs_dir: "dmdocs/",
    repos: [{ path: "apps/gateway", name: "gateway" }, { path: "apps/billing", name: "billing" }],
  });
  loadStateMock.mockReturnValue({
    last_run: {
      timestamp: "2026-03-08T00:00:00.000Z",
      repos: {
        "apps/gateway": { commit: "gw-base" },
        "apps/billing": { commit: "bill-base" },
      },
      skills_run: [],
    },
  });
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "repo-skill", allowed_targets: ["dmdocs/overview.md"], file_patterns: ["src/**"], scope: "repo" },
      body: "# Repo",
    },
    {
      frontmatter: { name: "cross-skill", allowed_targets: ["dmdocs/interactions.md"], file_patterns: ["services/**"], scope: "cross_repo" },
      body: "# Cross",
    },
  ]);
  explainSkillMatchesMock.mockImplementation((skills) => {
    return (skills as Array<{ frontmatter: { name: string } }>)
      .filter((s) => s.frontmatter.name === "cross-skill")
      .map((s) => ({
        skill: s,
        matchedFiles: ["services/api.ts"],
        matchedPatterns: ["services/**"],
      }));
  });

  await program.parseAsync(["node", "docmaint", "plan"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("\nCross-repo:");
  expect(console.log).toHaveBeenCalledWith("    - cross-skill");
});
