import type { Command } from "commander";
import { addRepo } from "../config.js";

export function registerAddRepoCommand(program: Command) {
  program
    .command("add-repo <path>")
    .description("Add a repo to the config")
    .option("--name <name>", "Display name for the repo (default: directory basename)")
    .action((repoPath: string, opts: { name?: string }) => {
      const root = process.cwd();

      try {
        addRepo(root, repoPath, opts.name);
        console.log(`Added repo: ${repoPath}`);
      } catch (err) {
        console.error((err as Error).message);
        process.exitCode = 1;
      }
    });
}
