import type { Command } from "commander";

export function registerInitCommand(program: Command) {
  program
    .command("init")
    .description("Bootstrap documentation for a repository")
    .action(() => {
      console.log("docmaint init: not yet implemented");
    });
}
