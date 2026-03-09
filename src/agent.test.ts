import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildCrossRepoPrompt,
  buildCrossRepoUpdatePrompt,
  buildPrompt,
  buildUpdatePrompt,
  detectAgentBackend,
} from "./agent.js";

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
