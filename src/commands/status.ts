import type { Command } from "commander";
import { loadState } from "../state.js";
import { getCurrentCommit } from "../git.js";
import { execSync } from "node:child_process";
import path from "node:path";

export function registerStatusCommand(program: Command) {
  program
    .command("status")
    .description("Show the current state of documentation")
    .action(() => {
      const root = process.cwd();
      const state = loadState(root);

      if (!state) {
        console.log("No previous run found. Run `docmaint init` first.");
        return;
      }

      console.log(`Last run: ${state.last_run.timestamp}`);
      console.log(`Skills run: ${state.last_run.skills_run.join(", ")}`);

      for (const [repoPath, info] of Object.entries(state.last_run.repos)) {
        const fullPath = path.resolve(root, repoPath);
        const currentCommit = getCurrentCommit(fullPath);
        const ahead = execSync(
          `git rev-list ${info.commit}..${currentCommit} --count`,
          { cwd: fullPath, encoding: "utf-8" },
        ).trim();

        console.log(`\nRepo: ${repoPath}`);
        console.log(`  Last documented: ${info.commit.slice(0, 7)}`);
        console.log(`  Current HEAD:    ${currentCommit.slice(0, 7)}`);
        console.log(`  Commits ahead:   ${ahead}`);
      }
    });
}
