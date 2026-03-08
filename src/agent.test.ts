import { buildPrompt, buildUpdatePrompt } from "./agent.js";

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
