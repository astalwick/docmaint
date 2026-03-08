import type { Command } from "commander";
import { copyBuiltinSkills } from "../skills.js";

export function registerRefreshSkillsCommand(program: Command) {
  program
    .command("refresh-skills")
    .description("Copy any missing built-in skills into .docmaint/skills")
    .action(() => {
      const root = process.cwd();
      const result = copyBuiltinSkills(root);

      if (result.added.length === 0) {
        console.log("No new built-in skills were added.");
      } else {
        console.log(`Added: ${result.added.join(", ")}`);
      }

      if (result.skipped.length === 0) {
        console.log("Skipped: none");
        return;
      }

      console.log(`Skipped existing: ${result.skipped.join(", ")}`);
    });
}
