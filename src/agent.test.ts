import { buildPrompt } from "./agent.js";

test("buildPrompt includes skill body and docs dir", () => {
  const prompt = buildPrompt("# Purpose\n\nDocument everything.", "dmdocs/");

  expect(prompt).toContain("# Purpose");
  expect(prompt).toContain("Document everything.");
  expect(prompt).toContain("dmdocs/");
  expect(prompt).toContain("index.md");
});
