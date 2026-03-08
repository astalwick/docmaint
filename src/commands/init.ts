import type { Command } from "commander";
import { loadConfig, createDefaultConfig, configDir } from "../config.js";
import { copyBuiltinSkills, listSkills, projectSkillsDir } from "../skills.js";

export function registerInitCommand(program: Command) {
  program
    .command("init")
    .description("Bootstrap documentation for a repository")
    .action(() => {
      const root = process.cwd();

      let config = loadConfig(root);
      if (config) {
        console.log(`Found existing config at ${configDir(root)}`);
      } else {
        config = createDefaultConfig(root);
        console.log(`Created ${configDir(root)}/config.yaml`);
      }

      copyBuiltinSkills(root);
      const skills = listSkills(projectSkillsDir(root));
      console.log(`Skills: ${skills.map((s) => s.name).join(", ")}`);

      console.log(`Agent: ${config.agent}`);
      console.log(`Docs dir: ${config.docs_dir}`);
      console.log(`Repos: ${config.repos.map((r) => r.path).join(", ")}`);
    });
}
