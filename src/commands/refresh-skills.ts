import type { Command } from "commander";
import { copyBuiltinSkills } from "../skills.js";
import { copyBuiltinMixins } from "../mixins.js";

export function registerRefreshSkillsCommand(program: Command) {
  program
    .command("refresh-skills")
    .description("Copy built-in skills and mixins into .docmaint")
    .option("--replace", "Overwrite existing skills and mixins with built-in versions")
    .action((opts: { replace?: boolean }) => {
      const root = process.cwd();
      const skills = copyBuiltinSkills(root, { replace: opts.replace });
      const mixins = copyBuiltinMixins(root, { replace: opts.replace });

      const nothingAdded = skills.added.length === 0 && skills.replaced.length === 0 && mixins.added.length === 0 && mixins.replaced.length === 0;
      const nothingSkipped = skills.skipped.length === 0 && mixins.skipped.length === 0;
      if (nothingAdded && nothingSkipped) {
        console.log("No built-in skills or mixins were added.");
        return;
      }
      if (skills.added.length > 0) {
        console.log(`Skills added: ${skills.added.join(", ")}`);
      }
      if (skills.replaced.length > 0) {
        console.log(`Skills replaced: ${skills.replaced.join(", ")}`);
      }
      if (mixins.added.length > 0) {
        console.log(`Mixins added: ${mixins.added.join(", ")}`);
      }
      if (mixins.replaced.length > 0) {
        console.log(`Mixins replaced: ${mixins.replaced.join(", ")}`);
      }
      if (skills.skipped.length > 0) {
        console.log(`Skills skipped existing: ${skills.skipped.join(", ")}`);
      }
      if (mixins.skipped.length > 0) {
        console.log(`Mixins skipped existing: ${mixins.skipped.join(", ")}`);
      }
    });
}
