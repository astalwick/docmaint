import type { Command } from "commander";
import { listSkills, projectSkillsDir } from "../skills.js";
import { listMixins, projectMixinsDir } from "../mixins.js";

export function registerLsCommand(program: Command) {
  program
    .command("ls")
    .description("List available skills and mixins")
    .action(() => {
      const root = process.cwd();
      const skills = listSkills(projectSkillsDir(root));
      const mixins = listMixins(projectMixinsDir(root));

      if (skills.length === 0 && mixins.length === 0) {
        console.log("No skills or mixins found. Run `docmaint init` first.");
        return;
      }

      if (skills.length > 0) {
        console.log("Skills:");
        for (const skill of skills) {
          const suffixes: string[] = [];
          if (skill.after) suffixes.push(`(after: ${skill.after.join(", ")})`);
          if (skill.after_only) suffixes.push("[after-only]");
          if (skill.final) suffixes.push("[final]");
          const suffix = suffixes.length > 0 ? ` ${suffixes.join(" ")}` : "";
          console.log(`${skill.name.padEnd(24)} ${skill.description}${suffix}`);
        }
      }

      if (mixins.length > 0) {
        if (skills.length > 0) {
          console.log("");
        }
        console.log("Mixins:");
        for (const mixin of mixins) {
          console.log(`${mixin.name.padEnd(24)} ${mixin.description}`);
        }
      }
    });
}
