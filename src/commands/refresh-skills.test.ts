import { Command } from "commander";
import { jest } from "@jest/globals";

const copyBuiltinSkillsMock = jest.fn();
const copyBuiltinMixinsMock = jest.fn();
const mockModule = (jest as typeof jest & {
  unstable_mockModule: (moduleName: string, factory: () => unknown) => void;
}).unstable_mockModule;

mockModule("../skills.js", () => ({
  copyBuiltinSkills: copyBuiltinSkillsMock,
}));

mockModule("../mixins.js", () => ({
  copyBuiltinMixins: copyBuiltinMixinsMock,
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
  copyBuiltinMixinsMock.mockReturnValue({
    added: ["coverage-discovery"],
    skipped: ["docs-awareness"],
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

  expect(console.log).toHaveBeenCalledWith("Skills added: repo-summary");
  expect(console.log).toHaveBeenCalledWith("Skills skipped existing: architecture-overview");
  expect(console.log).toHaveBeenCalledWith("Mixins added: coverage-discovery");
  expect(console.log).toHaveBeenCalledWith("Mixins skipped existing: docs-awareness");
});

test("refresh-skills --replace passes replace option and reports replaced", async () => {
  copyBuiltinSkillsMock.mockReturnValue({
    added: [],
    skipped: [],
    replaced: ["architecture-overview", "repo-summary"],
  });
  copyBuiltinMixinsMock.mockReturnValue({
    added: [],
    skipped: [],
    replaced: ["coverage-discovery", "docs-awareness"],
  });

  const program = new Command();
  registerRefreshSkillsCommand(program);

  await program.parseAsync(["node", "docmaint", "refresh-skills", "--replace"], { from: "node" });

  expect(copyBuiltinSkillsMock).toHaveBeenCalledWith(expect.any(String), { replace: true });
  expect(copyBuiltinMixinsMock).toHaveBeenCalledWith(expect.any(String), { replace: true });
  expect(console.log).toHaveBeenCalledWith("Skills replaced: architecture-overview, repo-summary");
  expect(console.log).toHaveBeenCalledWith("Mixins replaced: coverage-discovery, docs-awareness");
});

test("refresh-skills reports no-op when nothing added and nothing skipped", async () => {
  copyBuiltinSkillsMock.mockReturnValue({
    added: [],
    skipped: [],
    replaced: [],
  });
  copyBuiltinMixinsMock.mockReturnValue({
    added: [],
    skipped: [],
    replaced: [],
  });

  const program = new Command();
  registerRefreshSkillsCommand(program);

  await program.parseAsync(["node", "docmaint", "refresh-skills"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("No built-in skills or mixins were added.");
});

test("refresh-skills when nothing added but some skipped reports only skipped", async () => {
  copyBuiltinSkillsMock.mockReturnValue({
    added: [],
    skipped: ["architecture-overview"],
    replaced: [],
  });
  copyBuiltinMixinsMock.mockReturnValue({
    added: [],
    skipped: ["docs-awareness"],
    replaced: [],
  });

  const program = new Command();
  registerRefreshSkillsCommand(program);

  await program.parseAsync(["node", "docmaint", "refresh-skills"], { from: "node" });

  expect(console.log).not.toHaveBeenCalledWith("No built-in skills or mixins were added.");
  expect(console.log).toHaveBeenCalledWith("Skills skipped existing: architecture-overview");
  expect(console.log).toHaveBeenCalledWith("Mixins skipped existing: docs-awareness");
});
