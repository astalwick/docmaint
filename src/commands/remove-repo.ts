import type { Command } from "commander";
import { removeRepo } from "../config.js";

export function registerRemoveRepoCommand(program: Command) {
  program
    .command("remove-repo <path>")
    .description("Remove a repo from the config")
    .action((repoPath: string) => {
      const root = process.cwd();

      try {
        removeRepo(root, repoPath);
        console.log(`Removed repo: ${repoPath}`);
      } catch (err) {
        console.error((err as Error).message);
        process.exitCode = 1;
      }
    });
}
