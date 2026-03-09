import { Command } from "commander";
import { jest } from "@jest/globals";

const listSkillsMock = jest.fn();
const projectSkillsDirMock = jest.fn();
const listMixinsMock = jest.fn();
const projectMixinsDirMock = jest.fn();
const mockModule = (jest as typeof jest & {
  unstable_mockModule: (moduleName: string, factory: () => unknown) => void;
}).unstable_mockModule;

mockModule("../skills.js", () => ({
  listSkills: listSkillsMock,
  projectSkillsDir: projectSkillsDirMock,
}));

mockModule("../mixins.js", () => ({
  listMixins: listMixinsMock,
  projectMixinsDir: projectMixinsDirMock,
}));

const { registerLsCommand } = await import("./ls.js");

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  projectSkillsDirMock.mockReturnValue(".docmaint/skills");
  projectMixinsDirMock.mockReturnValue(".docmaint/mixins");
});

afterEach(() => {
  jest.restoreAllMocks();
});

test("ls prints skills and mixins in separate sections", async () => {
  listSkillsMock.mockReturnValue([
    { name: "architecture-overview", description: "Architecture doc." },
  ]);
  listMixinsMock.mockReturnValue([
    { name: "subsystem-discovery", description: "Track subsystems." },
  ]);

  const program = new Command();
  registerLsCommand(program);

  await program.parseAsync(["node", "docmaint", "ls"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("Skills:");
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining("architecture-overview"));
  expect(console.log).toHaveBeenCalledWith("Mixins:");
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining("subsystem-discovery"));
});

test("ls reports when neither skills nor mixins exist", async () => {
  listSkillsMock.mockReturnValue([]);
  listMixinsMock.mockReturnValue([]);

  const program = new Command();
  registerLsCommand(program);

  await program.parseAsync(["node", "docmaint", "ls"], { from: "node" });

  expect(console.log).toHaveBeenCalledWith("No skills or mixins found. Run `docmaint init` first.");
});
