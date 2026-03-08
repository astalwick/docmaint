import { buildPrompt, buildUpdatePrompt, detectAgentBackend } from "./agent.js";

test("buildPrompt includes repo context and docs dir", () => {
  const prompt = buildPrompt(
    "# Purpose\n\nDocument everything.",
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
});

test("buildUpdatePrompt includes repo context, changed files, and skill body", () => {
  const prompt = buildUpdatePrompt(
    "# Purpose\n\nDocument everything.",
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
