import { buildPrompt, buildUpdatePrompt } from "./agent.js";

test("buildPrompt includes skill body and docs dir", () => {
  const prompt = buildPrompt("# Purpose\n\nDocument everything.", "dmdocs/");

  expect(prompt).toContain("# Purpose");
  expect(prompt).toContain("Document everything.");
  expect(prompt).toContain("dmdocs/");
  expect(prompt).toContain("index.md");
});

test("buildUpdatePrompt includes changed files and skill body", () => {
  const prompt = buildUpdatePrompt(
    "# Purpose\n\nDocument everything.",
    "dmdocs/",
    ["src/cli.ts", "src/config.ts"],
  );

  expect(prompt).toContain("src/cli.ts");
  expect(prompt).toContain("src/config.ts");
  expect(prompt).toContain("# Purpose");
  expect(prompt).toContain("Document everything.");
  expect(prompt).toContain("dmdocs/");
  expect(prompt).toContain("Update the existing docs");
});
