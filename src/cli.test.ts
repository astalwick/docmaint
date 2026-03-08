import { Command } from "commander";
import { registerInitCommand } from "./commands/init.js";

test("registerInitCommand adds an init command to the program", () => {
  const program = new Command();
  registerInitCommand(program);

  const commandNames = program.commands.map((c) => c.name());
  expect(commandNames).toContain("init");
});
