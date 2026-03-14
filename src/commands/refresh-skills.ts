import type { Command } from "commander";
import { copyBuiltinSkills } from "../skills.js";

export function registerRefreshSkillsCommand(program: Command) {
  program
    .command("refresh-skills")
    .description("Copy any missing built-in skills into .docmaint/skills")
    .option("--replace", "Overwrite existing skills with built-in versions")
    .action((opts: { replace?: boolean }) => {
      const root = process.cwd();
      const result = copyBuiltinSkills(root, { replace: opts.replace });

      if (result.added.length === 0 && result.replaced.length === 0) {
        console.log("No new built-in skills were added.");
      }
      if (result.added.length > 0) {
        console.log(`Added: ${result.added.join(", ")}`);
      }
      if (result.replaced.length > 0) {
        console.log(`Replaced: ${result.replaced.join(", ")}`);
      }

      if (result.skipped.length === 0) {
        console.log("Skipped: none");
        return;
      }

      console.log(`Skipped existing: ${result.skipped.join(", ")}`);
    });
}
