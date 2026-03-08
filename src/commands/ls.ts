import type { Command } from "commander";
import { listSkills, projectSkillsDir } from "../skills.js";

export function registerLsCommand(program: Command) {
  program
    .command("ls")
    .description("List available skills")
    .action(() => {
      const root = process.cwd();
      const skills = listSkills(projectSkillsDir(root));

      if (skills.length === 0) {
        console.log("No skills found. Run `docmaint init` first.");
        return;
      }

      for (const skill of skills) {
        console.log(`${skill.name.padEnd(24)} ${skill.description}`);
      }
    });
}
