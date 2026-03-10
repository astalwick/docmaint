import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildCrossRepoPrompt,
  buildCrossRepoUpdatePrompt,
  buildPrompt,
  buildUpdatePrompt,
  cleanTemplateVars,
  detectAgentBackend,
} from "./agent.js";
import {
  buildPostPassPrompt,
  diffSnapshots,
  snapshotDocsDir,
} from "./pass.js";

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-"));
}

test("buildPrompt includes repo context and docs dir", () => {
  const root = makeTmpDir();
  fs.mkdirSync(path.join(root, ".docmaint", "memory"), { recursive: true });
  fs.mkdirSync(path.join(root, ".docmaint", "mixins", "subsystem-discovery"), { recursive: true });
  fs.writeFileSync(path.join(root, ".docmaint", "memory", "subsystems.yaml"), "items:\n  - name: auth\n");
  fs.writeFileSync(
    path.join(root, ".docmaint", "mixins", "subsystem-discovery", "MIXIN.md"),
    "---\nname: subsystem-discovery\ndescription: Track subsystems.\nmemory:\n  - subsystems\n---\nNote new subsystems you encounter.",
  );

  const prompt = buildPrompt(
    root,
    {
      frontmatter: {
        name: "architecture-overview",
        description: "Document architecture.",
        allowed_targets: ["dmdocs/architecture.md"],
        output_mode: "patch_or_create",
        memory: ["subsystems"],
        includes: ["subsystem-discovery"],
      },
      body: "# Purpose\n\nDocument everything.",
    },
    "gateway",
    "/tmp/gateway",
    "dmdocs/gateway",
  );

  expect(prompt).toContain("gateway");
  expect(prompt).toContain("/tmp/gateway");
  expect(prompt).toContain("# Purpose");
  expect(prompt).toContain("Document everything.");
  expect(prompt).toContain("dmdocs/gateway");
  expect(prompt).toContain("index.md");
  expect(prompt).toContain("## Memory: subsystems");
  expect(prompt).toContain("items:");
  expect(prompt).toContain("## Additional behavior: subsystem-discovery");
  expect(prompt).toContain("Note new subsystems you encounter.");

  fs.rmSync(root, { recursive: true, force: true });
});

test("buildUpdatePrompt includes repo context, changed files, skill body, and deduplicated memory", () => {
  const root = makeTmpDir();
  fs.mkdirSync(path.join(root, ".docmaint", "mixins", "subsystem-discovery"), { recursive: true });
  fs.writeFileSync(
    path.join(root, ".docmaint", "mixins", "subsystem-discovery", "MIXIN.md"),
    "---\nname: subsystem-discovery\ndescription: Track subsystems.\nmemory:\n  - subsystems\n---\nNote new subsystems you encounter.",
  );

  const prompt = buildUpdatePrompt(
    root,
    {
      frontmatter: {
        name: "subsystem-deep-dive",
        description: "Deep dive.",
        allowed_targets: ["dmdocs/subsystems/**"],
        output_mode: "patch_or_create",
        memory: ["subsystems"],
        includes: ["subsystem-discovery"],
      },
      body: "# Purpose\n\nDocument everything.",
    },
    "gateway",
    "/tmp/gateway",
    "dmdocs/gateway",
    ["src/cli.ts", "src/config.ts"],
  );

  expect(prompt).toContain("gateway");
  expect(prompt).toContain("/tmp/gateway");
  expect(prompt).toContain("src/cli.ts");
  expect(prompt).toContain("src/config.ts");
  expect(prompt).toContain("# Purpose");
  expect(prompt).toContain("Document everything.");
  expect(prompt).toContain("dmdocs/gateway");
  expect(prompt).toContain("Update the existing docs");
  expect(prompt).toContain("## Memory: subsystems");
  expect(prompt).toContain("The current contents of .docmaint/memory/subsystems.yaml are empty.");
  expect(prompt.match(/## Memory: subsystems/g)).toHaveLength(1);

  fs.rmSync(root, { recursive: true, force: true });
});

test("buildCrossRepoPrompt includes all repos and skill instructions", () => {
  const root = makeTmpDir();
  const prompt = buildCrossRepoPrompt(
    root,
    {
      frontmatter: {
        name: "service-interactions",
        description: "Document cross-repo interactions.",
        allowed_targets: ["dmdocs/interactions.md"],
        output_mode: "patch_or_create",
        scope: "cross_repo",
      },
      body: "# Purpose\n\nDocument interactions.",
    },
    [
      { name: "gateway", path: "/tmp/gateway" },
      { name: "billing", path: "/tmp/billing" },
    ],
    "dmdocs",
  );

  expect(prompt).toContain("interactions across multiple repositories");
  expect(prompt).toContain("gateway at /tmp/gateway");
  expect(prompt).toContain("billing at /tmp/billing");
  expect(prompt).toContain("# Purpose");
  expect(prompt).toContain("Document interactions.");
  expect(prompt).toContain("All files must be written under dmdocs.");

  fs.rmSync(root, { recursive: true, force: true });
});

test("buildCrossRepoUpdatePrompt includes changed files grouped by repo", () => {
  const root = makeTmpDir();
  const prompt = buildCrossRepoUpdatePrompt(
    root,
    {
      frontmatter: {
        name: "service-interactions",
        description: "Document cross-repo interactions.",
        allowed_targets: ["dmdocs/interactions.md"],
        output_mode: "patch_or_create",
        scope: "cross_repo",
      },
      body: "# Purpose\n\nDocument interactions.",
    },
    [
      { name: "gateway", path: "/tmp/gateway" },
      { name: "billing", path: "/tmp/billing" },
    ],
    "dmdocs",
    {
      gateway: ["src/routes/orders.ts", "openapi/orders.yaml"],
      billing: ["services/invoices.ts"],
    },
  );

  expect(prompt).toContain("updating cross-repository documentation");
  expect(prompt).toContain("gateway at /tmp/gateway");
  expect(prompt).toContain("billing at /tmp/billing");
  expect(prompt).toContain("src/routes/orders.ts");
  expect(prompt).toContain("openapi/orders.yaml");
  expect(prompt).toContain("services/invoices.ts");
  expect(prompt).toContain("Update the existing docs to reflect these changes. Do not rewrite from scratch.");
  expect(prompt).toContain("# Purpose");

  fs.rmSync(root, { recursive: true, force: true });
});

test("detectAgentBackend recognizes claude binaries", () => {
  expect(detectAgentBackend("claude")).toBe("claude");
  expect(detectAgentBackend("/usr/local/bin/claude")).toBe("claude");
  expect(detectAgentBackend("claude-code")).toBe("claude");
});

test("detectAgentBackend recognizes codex binaries", () => {
  expect(detectAgentBackend("codex")).toBe("codex");
  expect(detectAgentBackend("/opt/homebrew/bin/codex")).toBe("codex");
  expect(detectAgentBackend("codex-cli")).toBe("codex");
});

test("detectAgentBackend returns null for unknown backends", () => {
  expect(detectAgentBackend("cursor-agent")).toBeNull();
  expect(detectAgentBackend("foo")).toBeNull();
});

describe("snapshotDocsDir", () => {
  test("returns file map for .md files", () => {
    const tmp = makeTmpDir();
    fs.mkdirSync(path.join(tmp, "sub"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "a.md"), "alpha");
    fs.writeFileSync(path.join(tmp, "sub", "b.md"), "beta");
    fs.writeFileSync(path.join(tmp, "c.txt"), "ignored");

    const snapshot = snapshotDocsDir(tmp);
    expect(snapshot.get("a.md")).toBe("alpha");
    expect(snapshot.get(path.join("sub", "b.md"))).toBe("beta");
    expect(snapshot.has("c.txt")).toBe(false);
    expect(snapshot.size).toBe(2);

    fs.rmSync(tmp, { recursive: true });
  });

  test("returns empty map for missing directory", () => {
    const snapshot = snapshotDocsDir("/nonexistent/path");
    expect(snapshot.size).toBe(0);
  });
});

describe("diffSnapshots", () => {
  test("detects new files", () => {
    const before = new Map<string, string>();
    const after = new Map([["new.md", "content"]]);
    expect(diffSnapshots(before, after)).toEqual(["new.md"]);
  });

  test("detects changed files", () => {
    const before = new Map([["a.md", "old"]]);
    const after = new Map([["a.md", "new"]]);
    expect(diffSnapshots(before, after)).toEqual(["a.md"]);
  });

  test("ignores unchanged files", () => {
    const before = new Map([["a.md", "same"]]);
    const after = new Map([["a.md", "same"]]);
    expect(diffSnapshots(before, after)).toEqual([]);
  });
});

describe("buildPostPassPrompt", () => {
  test("resolves template variables referenced in skill body", () => {
    const root = makeTmpDir();
    const result = buildPostPassPrompt(root, {
      frontmatter: { name: "review", description: "Review docs." },
      body: "Skill: {previous_skill_name}\nFiles:\n{touched_files}\nDir: {docs_dir}",
    }, {
      previousSkillName: "architecture-overview",
      previousSkillDescription: "Architecture.",
      previousSkillPrompt: "Generate architecture docs.",
      touchedFiles: ["architecture.md", "subsystems/auth.md"],
      docsDir: "/tmp/docs",
    });

    expect(result).toContain("Skill: architecture-overview");
    expect(result).toContain("architecture.md\nsubsystems/auth.md");
    expect(result).toContain("Dir: /tmp/docs");
    expect(result).toContain("Documentation lives under /tmp/docs");

    fs.rmSync(root, { recursive: true, force: true });
  });

  test("unreferenced variables do not appear in output", () => {
    const root = makeTmpDir();
    const result = buildPostPassPrompt(root, {
      frontmatter: { name: "simple", description: "Simple." },
      body: "Just check {touched_files}.",
    }, {
      previousSkillName: "arch",
      previousSkillDescription: "Arch.",
      previousSkillPrompt: "long prompt here",
      touchedFiles: ["a.md"],
      docsDir: "/tmp/docs",
    });

    expect(result).toContain("Just check a.md.");
    expect(result).not.toContain("{previous_skill_prompt}");
    expect(result).not.toContain("long prompt here");

    fs.rmSync(root, { recursive: true, force: true });
  });
});

test("cleanTemplateVars replaces unresolved template variables with n/a", () => {
  const text = "Skill: {previous_skill_name}\nFiles: {touched_files}\nPlain text stays.";
  const result = cleanTemplateVars(text);
  expect(result).toBe("Skill: n/a\nFiles: n/a\nPlain text stays.");
});

test("buildPrompt cleans template variables for after-only skills run directly", () => {
  const root = makeTmpDir();
  const prompt = buildPrompt(
    root,
    {
      frontmatter: { name: "review", description: "Review." },
      body: "Previous: {previous_skill_name}\nFiles:\n{touched_files}",
    },
    "myrepo",
    "/tmp/myrepo",
    "dmdocs",
  );

  expect(prompt).toContain("Previous: n/a");
  expect(prompt).toContain("Files:\nn/a");
  expect(prompt).not.toContain("{previous_skill_name}");
  expect(prompt).not.toContain("{touched_files}");

  fs.rmSync(root, { recursive: true, force: true });
});
