import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import { jest } from "@jest/globals";

const loadConfigMock = jest.fn();
const loadAllSkillsMock = jest.fn();
const matchSkillsMock = jest.fn();
const projectSkillsDirMock = jest.fn();
const agentExistsMock = jest.fn();
const buildCrossRepoUpdatePromptMock = jest.fn();
const buildFinalCrossRepoPromptMock = jest.fn();
const buildFinalRepoPromptMock = jest.fn();
const buildUpdatePromptMock = jest.fn();
const detectAgentBackendMock = jest.fn();
const runPassMock = jest.fn();
const runAfterPassesMock = jest.fn();
function snapshotDocsDirMock(dir: string) {
  const result = new Map<string, string>();
  if (!fs.existsSync(dir)) return result;

  function walk(current: string) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith(".md")) {
        result.set(path.relative(dir, full), fs.readFileSync(full, "utf-8"));
      }
    }
  }

  walk(dir);
  return result;
}
function diffSnapshotsMock(before: Map<string, string>, after: Map<string, string>) {
  const touched: string[] = [];
  for (const [file, content] of after) {
    if (!before.has(file) || before.get(file) !== content) touched.push(file);
  }
  return touched;
}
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
  agentExists: agentExistsMock,
  buildCrossRepoUpdatePrompt: buildCrossRepoUpdatePromptMock,
  buildFinalCrossRepoPrompt: buildFinalCrossRepoPromptMock,
  buildFinalRepoPrompt: buildFinalRepoPromptMock,
  buildUpdatePrompt: buildUpdatePromptMock,
  detectAgentBackend: detectAgentBackendMock,
}));

mockModule("../pass.js", () => ({
  diffSnapshots: diffSnapshotsMock,
  runPass: runPassMock,
  runAfterPasses: runAfterPassesMock,
  snapshotDocsDir: snapshotDocsDirMock,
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

const { registerRunCommand } = await import("./run.js");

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
  buildFinalCrossRepoPromptMock.mockReturnValue("cross-final-prompt");
  buildFinalRepoPromptMock.mockReturnValue("final-prompt");
  buildUpdatePromptMock.mockReturnValue("prompt");
  agentExistsMock.mockReturnValue(true);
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

test("run uses --agent over config agent", async () => {
  const program = new Command();
  registerRunCommand(program);

  await program.parseAsync(["node", "docmaint", "run", "--agent", "codex"], { from: "node" });

  expect(runPassMock).toHaveBeenCalledWith(
    expect.objectContaining({ agent: "codex" }),
  );
  expect(detectAgentBackendMock).toHaveBeenCalledWith("codex");
});

test("run uses --docs-dir over config docs dir", async () => {
  const program = new Command();
  registerRunCommand(program);

  await program.parseAsync(["node", "docmaint", "run", "--docs-dir", "tmpdocs/"], { from: "node" });

  expect(buildUpdatePromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Skill" }),
    expect.any(String),
    path.resolve(process.cwd(), "."),
    "tmpdocs/",
    ["src/cli.ts"],
  );
});

test("run uses --since when there is no prior state", async () => {
  const program = new Command();
  registerRunCommand(program);
  loadStateMock.mockReturnValue(null);

  await program.parseAsync(["node", "docmaint", "run", "--since", "HEAD~1"], { from: "node" });

  expect(resolveCommitMock).toHaveBeenCalledWith(path.resolve(process.cwd(), "."), "HEAD~1");
  expect(getChangedFilesMock).toHaveBeenCalledWith(path.resolve(process.cwd(), "."), "abc123-resolved");
});

test("run does a full pass when no state exists and --all is not given", async () => {
  const program = new Command();
  registerRunCommand(program);
  loadStateMock.mockReturnValue(null);

  await program.parseAsync(["node", "docmaint", "run"], { from: "node" });

  // Should run without needing changed files (full pass)
  expect(runPassMock).toHaveBeenCalled();
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining("full pass"));
});

test("run --all forces a full pass even with state", async () => {
  const program = new Command();
  registerRunCommand(program);

  await program.parseAsync(["node", "docmaint", "run", "--all"], { from: "node" });

  // Should not call getChangedFiles or matchSkills
  expect(matchSkillsMock).not.toHaveBeenCalled();
  expect(runPassMock).toHaveBeenCalled();
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining("full pass"));
});

test("run --skill works without state", async () => {
  const program = new Command();
  registerRunCommand(program);
  loadStateMock.mockReturnValue(null);

  await program.parseAsync(["node", "docmaint", "run", "--skill", "skill-a"], { from: "node" });

  expect(runPassMock).toHaveBeenCalled();
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining("via --skill"));
});

test("run fails before invoking the agent when --since is invalid", async () => {
  const program = new Command();
  registerRunCommand(program);
  resolveCommitMock.mockImplementation(() => {
    throw new Error("bad commit");
  });

  await program.parseAsync(["node", "docmaint", "run", "--since", "missing"], { from: "node" });

  expect(runPassMock).not.toHaveBeenCalled();
  expect(writeStateMock).not.toHaveBeenCalled();
  expect(console.error).toHaveBeenCalledWith("Repo .: baseline commit missing is not available.");
});

test("run exits early when no skills are available", async () => {
  const program = new Command();
  registerRunCommand(program);
  loadAllSkillsMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "run"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("No skills found. Run `docmaint init` or `docmaint refresh-skills`.");
  expect(runPassMock).not.toHaveBeenCalled();
  expect(writeStateMock).not.toHaveBeenCalled();
});

test("run sets non-zero exit code when a skill fails", async () => {
  const program = new Command();
  registerRunCommand(program);
  runPassMock.mockImplementation(async () => ({ exitCode: 2, touchedFiles: [] }));

  await program.parseAsync(["node", "docmaint", "run"], { from: "node" });

  expect(process.exitCode).toBe(1);
});

test("run --repo filters to named repos", async () => {
  const program = new Command();
  registerRunCommand(program);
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

  await program.parseAsync(["node", "docmaint", "run", "--repo", "apps/gateway"], { from: "node" });

  expect(resolveCommitMock).toHaveBeenCalledTimes(1);
  expect(resolveCommitMock).toHaveBeenCalledWith(path.resolve(root, "apps/gateway"), "gateway-base");
});

test("run runs matching cross-repo skills with grouped changed files", async () => {
  const program = new Command();
  registerRunCommand(program);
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

  await program.parseAsync(["node", "docmaint", "run"], { from: "node" });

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

test("run excludes after_only skills from default run but includes them with --skill", async () => {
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
  matchSkillsMock.mockImplementation((skills) => skills);
  buildUpdatePromptMock.mockReturnValue("prompt");

  // Default run: only arch runs
  const program1 = new Command();
  registerRunCommand(program1);
  await program1.parseAsync(["node", "docmaint", "run"], { from: "node" });
  expect(buildUpdatePromptMock).toHaveBeenCalledTimes(1);
  expect(buildUpdatePromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Arch" }),
    expect.any(String),
    expect.any(String),
    expect.any(String),
    expect.any(Array),
  );

  buildUpdatePromptMock.mockClear();
  runPassMock.mockClear();

  // --skill review: review runs
  const program2 = new Command();
  registerRunCommand(program2);
  await program2.parseAsync(["node", "docmaint", "run", "--skill", "review"], { from: "node" });
  expect(buildUpdatePromptMock).toHaveBeenCalledTimes(1);
  expect(buildUpdatePromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Review" }),
    expect.any(String),
    expect.any(String),
    expect.any(String),
    expect.any(Array),
  );
});

test("run executes final skills after repo skills", async () => {
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "arch", description: "Architecture", scope: "repo" },
      body: "# Arch",
    },
    {
      frontmatter: { name: "docs-index", description: "Docs index", final: true, scope: "repo" },
      body: "# Index",
    },
  ]);
  matchSkillsMock.mockImplementation((skills) => skills);
  runPassMock.mockImplementation(async (args: unknown) => {
    const { prompt, docsDir } = args as { prompt: string; docsDir: string };
    fs.mkdirSync(docsDir, { recursive: true });
    if (prompt === "prompt") {
      fs.writeFileSync(path.join(docsDir, "overview.md"), "overview");
      return { exitCode: 0, touchedFiles: ["overview.md"] };
    }

    fs.writeFileSync(path.join(docsDir, "CONTENTS.md"), "index");
    return { exitCode: 0, touchedFiles: ["CONTENTS.md"] };
  });

  const program = new Command();
  registerRunCommand(program);

  await program.parseAsync(["node", "docmaint", "run"], { from: "node" });

  expect(buildUpdatePromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Arch" }),
    expect.any(String),
    expect.any(String),
    expect.any(String),
    expect.any(Array),
  );
  expect(buildFinalRepoPromptMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({ body: "# Index" }),
    expect.any(String),
    expect.any(String),
    expect.any(String),
    ["overview.md"],
  );
  expect(runPassMock).toHaveBeenNthCalledWith(1, expect.objectContaining({ prompt: "prompt" }));
  expect(runPassMock).toHaveBeenNthCalledWith(2, expect.objectContaining({ prompt: "final-prompt" }));
  // runAfterPasses should be called for both primary and final skills
  expect(runAfterPassesMock).toHaveBeenCalledTimes(2);
  expect(runAfterPassesMock).toHaveBeenLastCalledWith(
    expect.objectContaining({
      skill: expect.objectContaining({ body: "# Index" }),
      touchedFiles: ["CONTENTS.md"],
    }),
  );
  expect(writeStateMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({
      last_run: expect.objectContaining({ skills_run: ["arch", "docs-index"] }),
    }),
  );
});

test("run includes final skills with --skill", async () => {
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "docs-index", description: "Docs index", final: true, scope: "repo" },
      body: "# Index",
    },
  ]);
  matchSkillsMock.mockImplementation((skills) => skills);

  const program = new Command();
  registerRunCommand(program);

  await program.parseAsync(["node", "docmaint", "run", "--skill", "docs-index"], { from: "node" });

  expect(buildUpdatePromptMock).not.toHaveBeenCalled();
  expect(buildFinalRepoPromptMock).toHaveBeenCalledTimes(1);
  expect(runPassMock).toHaveBeenCalledWith(expect.objectContaining({ prompt: "final-prompt" }));
});

test("run --repo preserves state for repos outside the filter", async () => {
  const program = new Command();
  registerRunCommand(program);
  loadConfigMock.mockReturnValue({
    agent: "claude",
    docs_dir: "dmdocs/",
    repos: [{ path: "apps/gateway", name: "gateway" }, { path: "apps/billing", name: "billing" }],
  });
  loadStateMock.mockReturnValue({
    last_run: {
      timestamp: "2026-03-08T00:00:00.000Z",
      repos: {
        "apps/gateway": { commit: "gateway-prev" },
        "apps/billing": { commit: "billing-prev" },
      },
      skills_run: ["skill-a"],
    },
  });
  resolveCommitMock.mockReturnValue("resolved");
  getCurrentCommitMock.mockReturnValue("gateway-new");

  await program.parseAsync(["node", "docmaint", "run", "--repo", "apps/gateway"], { from: "node" });

  // State should include the new gateway commit AND the preserved billing commit
  expect(writeStateMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({
      last_run: expect.objectContaining({
        repos: expect.objectContaining({
          "apps/gateway": { commit: "gateway-new" },
          "apps/billing": { commit: "billing-prev" },
        }),
      }),
    }),
  );
});

test("run treats skill as failed when a post-pass fails", async () => {
  const program = new Command();
  registerRunCommand(program);
  loadAllSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "arch", description: "Architecture", scope: "repo" },
      body: "# Arch",
    },
  ]);
  matchSkillsMock.mockReturnValue([
    {
      frontmatter: { name: "arch", description: "Architecture", scope: "repo" },
      body: "# Arch",
    },
  ]);
  buildUpdatePromptMock.mockReturnValue("prompt");
  runPassMock.mockImplementation(async () => ({ exitCode: 0, touchedFiles: ["arch.md"] }));
  runAfterPassesMock.mockImplementation(async () => false);

  await program.parseAsync(["node", "docmaint", "run"], { from: "node" });

  expect(process.exitCode).toBe(1);
  expect(writeStateMock).toHaveBeenCalledWith(
    root,
    expect.objectContaining({
      last_run: expect.objectContaining({
        skills_run: [],
        skills_failed: ["arch"],
      }),
    }),
  );
});

test("run exits early when not a git repository", async () => {
  const program = new Command();
  registerRunCommand(program);
  getCurrentCommitMock.mockImplementation(() => {
    throw new Error("not a git repo");
  });

  await program.parseAsync(["node", "docmaint", "run"], { from: "node" });

  expect(process.exitCode).toBe(1);
  expect(console.error).toHaveBeenCalledWith("Not a git repository.");
  expect(runPassMock).not.toHaveBeenCalled();
});

test("run exits early when agent binary is not found", async () => {
  const program = new Command();
  registerRunCommand(program);
  agentExistsMock.mockReturnValue(false);

  await program.parseAsync(["node", "docmaint", "run"], { from: "node" });

  expect(process.exitCode).toBe(1);
  expect(console.error).toHaveBeenCalledWith("Agent CLI 'claude' not found on PATH.");
  expect(runPassMock).not.toHaveBeenCalled();
});

test("run retries previously failed skills even with no changed files", async () => {
  const program = new Command();
  registerRunCommand(program);
  loadStateMock.mockReturnValue({
    last_run: {
      timestamp: "2026-03-08T00:00:00.000Z",
      repos: { ".": { commit: "abc123" } },
      skills_run: [],
      skills_failed: ["skill-a"],
    },
  });
  getChangedFilesMock.mockReturnValue([]);
  matchSkillsMock.mockReturnValue([]);

  await program.parseAsync(["node", "docmaint", "run"], { from: "node" });

  expect(runPassMock).toHaveBeenCalled();
  expect(console.log).toHaveBeenCalledWith("Retrying previously failed: skill-a");
});

test("run shows progress counters", async () => {
  const program = new Command();
  registerRunCommand(program);

  await program.parseAsync(["node", "docmaint", "run"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("Running skill: skill-a (1/1)");
});
