import { Command } from "commander";
import { jest } from "@jest/globals";

const copyBuiltinSkillsMock = jest.fn();
const mockModule = (jest as typeof jest & {
  unstable_mockModule: (moduleName: string, factory: () => unknown) => void;
}).unstable_mockModule;

mockModule("../skills.js", () => ({
  copyBuiltinSkills: copyBuiltinSkillsMock,
}));

const { registerRefreshSkillsCommand } = await import("./refresh-skills.js");

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  copyBuiltinSkillsMock.mockReturnValue({
    added: ["repo-summary"],
    skipped: ["architecture-overview"],
    replaced: [],
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

test("refresh-skills reports added and skipped skills", async () => {
  const program = new Command();
  registerRefreshSkillsCommand(program);

  await program.parseAsync(["node", "docmaint", "refresh-skills"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("Added: repo-summary");
  expect(console.log).toHaveBeenCalledWith("Skipped existing: architecture-overview");
});

test("refresh-skills --replace passes replace option and reports replaced", async () => {
  copyBuiltinSkillsMock.mockReturnValue({
    added: [],
    skipped: [],
    replaced: ["architecture-overview", "repo-summary"],
  });

  const program = new Command();
  registerRefreshSkillsCommand(program);

  await program.parseAsync(["node", "docmaint", "refresh-skills", "--replace"], { from: "node" });

  expect(copyBuiltinSkillsMock).toHaveBeenCalledWith(expect.any(String), { replace: true });
  expect(console.log).toHaveBeenCalledWith("Replaced: architecture-overview, repo-summary");
});
