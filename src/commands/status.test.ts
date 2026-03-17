import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import { jest } from "@jest/globals";

const loadConfigMock = jest.fn();
const loadStateMock = jest.fn();
const loadAllSkillsMock = jest.fn();
const matchSkillsMock = jest.fn();
const projectSkillsDirMock = jest.fn();
const getChangedFilesMock = jest.fn();
const getCurrentCommitMock = jest.fn();
const resolveCommitMock = jest.fn();
const countCommitsAheadMock = jest.fn();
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
  loadAllSkills: loadAllSkillsMock,
  matchSkills: matchSkillsMock,
  projectSkillsDir: projectSkillsDirMock,
}));

mockModule("../git.js", () => ({
  getChangedFiles: getChangedFilesMock,
  getCurrentCommit: getCurrentCommitMock,
  resolveCommit: resolveCommitMock,
  countCommitsAhead: countCommitsAheadMock,
}));

const { registerStatusCommand } = await import("./status.js");

function makeTmpDir(): string {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-")));
}

let root = "";
let previousCwd = "";

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  process.exitCode = undefined;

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
  resolveCommitMock.mockReturnValue("abc123-resolved");
  getCurrentCommitMock.mockReturnValue("def456");
  countCommitsAheadMock.mockReturnValue(3);
  getChangedFilesMock.mockReturnValue(["src/cli.ts"]);
  matchSkillsMock.mockReturnValue([]);
});

afterEach(() => {
  process.chdir(previousCwd);
  fs.rmSync(root, { recursive: true, force: true });
  process.exitCode = undefined;
  jest.restoreAllMocks();
});

test("status uses repo-scoped skills for per-repo matching", async () => {
  const program = new Command();
  registerStatusCommand(program);

  const repoSkill = {
    frontmatter: { name: "repo-skill", allowed_targets: ["dmdocs/a.md"], file_patterns: ["src/**"], scope: "repo" },
    body: "# Repo",
  };
  const crossSkill = {
    frontmatter: { name: "cross-skill", allowed_targets: ["dmdocs/b.md"], file_patterns: ["src/**"], scope: "cross_repo" },
    body: "# Cross",
  };
  loadAllSkillsMock.mockReturnValue([repoSkill, crossSkill]);
  matchSkillsMock.mockReturnValue([repoSkill]);

  await program.parseAsync(["node", "docmaint", "status"], { from: "node" });

  // Per-repo matchSkills should receive only repo-scoped skills
  expect(matchSkillsMock).toHaveBeenCalledWith(
    [repoSkill],
    ["src/cli.ts"],
  );
});

test("status --exit-code sets a non-zero exit code when docs are stale", async () => {
  const program = new Command();
  registerStatusCommand(program);

  const repoSkill = {
    frontmatter: { name: "repo-skill", allowed_targets: ["a.md"], file_patterns: ["src/**"], scope: "repo" },
    body: "# Repo",
  };
  loadAllSkillsMock.mockReturnValue([repoSkill]);
  matchSkillsMock.mockReturnValue([repoSkill]);

  await program.parseAsync(["node", "docmaint", "status", "--exit-code"], { from: "node" });

  expect(process.exitCode).toBe(1);
});

test("status --exit-code leaves the exit code alone when nothing would run", async () => {
  const program = new Command();
  registerStatusCommand(program);

  const repoSkill = {
    frontmatter: { name: "repo-skill", allowed_targets: ["a.md"], file_patterns: ["src/**"], scope: "repo" },
    body: "# Repo",
  };
  loadAllSkillsMock.mockReturnValue([repoSkill]);
  matchSkillsMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "status", "--exit-code"], { from: "node" });

  expect(process.exitCode).toBeUndefined();
});

test("status --exit-code returns non-zero when there is no previous run", async () => {
  const program = new Command();
  registerStatusCommand(program);

  loadStateMock.mockReturnValue(null);

  await program.parseAsync(["node", "docmaint", "status", "--exit-code"], { from: "node" });

  expect(process.exitCode).toBe(1);
});

test("status --exit-code returns non-zero for previously failed skills even without changes", async () => {
  const program = new Command();
  registerStatusCommand(program);

  loadStateMock.mockReturnValue({
    last_run: {
      timestamp: "2026-03-08T00:00:00.000Z",
      repos: { ".": { commit: "abc123" } },
      skills_run: [],
      skills_failed: ["repo-skill"],
    },
  });

  const repoSkill = {
    frontmatter: { name: "repo-skill", allowed_targets: ["a.md"], file_patterns: ["src/**"], scope: "repo" },
    body: "# Repo",
  };
  loadAllSkillsMock.mockReturnValue([repoSkill]);
  getChangedFilesMock.mockReturnValue([]);
  matchSkillsMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "status", "--exit-code"], { from: "node" });

  expect(process.exitCode).toBe(1);
  expect(console.log).toHaveBeenCalledWith("  Skills ready: repo-skill");
});

test("status shows cross-repo section with matched skills", async () => {
  const program = new Command();
  registerStatusCommand(program);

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

  const repoSkill = {
    frontmatter: { name: "repo-skill", allowed_targets: ["dmdocs/a.md"], file_patterns: ["src/**"], scope: "repo" },
    body: "# Repo",
  };
  const crossSkill = {
    frontmatter: { name: "cross-skill", allowed_targets: ["dmdocs/b.md"], file_patterns: ["src/**"], scope: "cross_repo" },
    body: "# Cross",
  };
  loadAllSkillsMock.mockReturnValue([repoSkill, crossSkill]);
  matchSkillsMock.mockImplementation((skills) =>
    (skills as Array<{ frontmatter: { scope: string } }>)[0].frontmatter.scope === "cross_repo"
      ? [crossSkill]
      : [repoSkill],
  );

  await program.parseAsync(["node", "docmaint", "status"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("\nCross-repo:");
  expect(console.log).toHaveBeenCalledWith("  Skills ready: cross-skill");
});

test("status shows final repo skills when repo skills are ready", async () => {
  const program = new Command();
  registerStatusCommand(program);

  const repoSkill = {
    frontmatter: { name: "repo-skill", allowed_targets: ["dmdocs/a.md"], file_patterns: ["src/**"], scope: "repo" },
    body: "# Repo",
  };
  const finalSkill = {
    frontmatter: { name: "docs-index", allowed_targets: ["dmdocs/CONTENTS.md"], final: true, scope: "repo" },
    body: "# Index",
  };
  loadAllSkillsMock.mockReturnValue([repoSkill, finalSkill]);
  matchSkillsMock.mockReturnValue([repoSkill]);

  await program.parseAsync(["node", "docmaint", "status"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("  Final skills ready: docs-index");
});

test("status shows final cross-repo skills when repo work would run", async () => {
  const program = new Command();
  registerStatusCommand(program);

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

  const repoSkill = {
    frontmatter: { name: "repo-skill", allowed_targets: ["dmdocs/a.md"], file_patterns: ["src/**"], scope: "repo" },
    body: "# Repo",
  };
  const finalCrossSkill = {
    frontmatter: { name: "root-index", allowed_targets: ["dmdocs/README.md"], final: true, scope: "cross_repo" },
    body: "# Root Index",
  };
  loadAllSkillsMock.mockReturnValue([repoSkill, finalCrossSkill]);
  matchSkillsMock.mockImplementation((skills) => {
    const names = (skills as Array<{ frontmatter: { name: string } }>).map((skill) => skill.frontmatter.name);
    return names.includes("repo-skill") ? [repoSkill] : [];
  });

  await program.parseAsync(["node", "docmaint", "status"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("\nCross-repo:");
  expect(console.log).toHaveBeenCalledWith("  Final skills ready: root-index");
});

test("status cross-repo section reports no changes when repos are up to date", async () => {
  const program = new Command();
  registerStatusCommand(program);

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

  const crossSkill = {
    frontmatter: { name: "cross-skill", allowed_targets: ["dmdocs/b.md"], file_patterns: ["src/**"], scope: "cross_repo" },
    body: "# Cross",
  };
  loadAllSkillsMock.mockReturnValue([crossSkill]);
  getChangedFilesMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "status"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("\nCross-repo:");
  expect(console.log).toHaveBeenCalledWith("  No changed files across repos.");
});

test("status omits cross-repo section when no cross-repo skills exist", async () => {
  const program = new Command();
  registerStatusCommand(program);

  loadAllSkillsMock.mockReturnValue([{
    frontmatter: { name: "repo-skill", allowed_targets: ["dmdocs/a.md"], file_patterns: ["src/**"] },
    body: "# Repo",
  }]);
  matchSkillsMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "status"], { from: "node" });

  const logCalls = (console.log as jest.Mock).mock.calls.map((c) => c[0]);
  expect(logCalls).not.toContainEqual("\nCross-repo:");
});
