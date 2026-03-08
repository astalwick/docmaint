import type { Command } from "commander";
import { loadConfig, createDefaultConfig, configDir } from "../config.js";
import { copyBuiltinSkills, listSkills, loadSkill, projectSkillsDir } from "../skills.js";
import { buildPrompt, invokeAgent } from "../agent.js";
import { writeState } from "../state.js";
import { getCurrentCommit } from "../git.js";
import path from "node:path";

export function registerInitCommand(program: Command) {
  program
    .command("init")
    .description("Bootstrap documentation for a repository")
    .action(async () => {
      const root = process.cwd();

      let config = loadConfig(root);
      if (config) {
        console.log(`Found existing config at ${configDir(root)}`);
      } else {
        config = createDefaultConfig(root);
        console.log(`Created ${configDir(root)}/config.yaml`);
      }

      copyBuiltinSkills(root);
      const skillsDir = projectSkillsDir(root);
      const skills = listSkills(skillsDir);
      console.log(`Skills: ${skills.map((s) => s.name).join(", ")}`);

      // Capture commits before the agent runs — the agent has Bash access
      // and could create commits, so we want the "before" state.
      const repos: Record<string, { commit: string }> = {};
      for (const repo of config.repos) {
        const repoPath = path.resolve(root, repo.path);
        repos[repo.path] = { commit: getCurrentCommit(repoPath) };
      }

      const skillsSucceeded: string[] = [];

      for (const repo of config.repos) {
        const repoPath = path.resolve(root, repo.path);
        console.log(`\nDocumenting ${repoPath}...`);

        for (const skillInfo of skills) {
          console.log(`Running skill: ${skillInfo.name}`);
          const skill = loadSkill(path.join(skillsDir, skillInfo.name));
          const prompt = buildPrompt(skill.body, config.docs_dir);
          const result = await invokeAgent({
            prompt,
            workingDir: repoPath,
            agent: config.agent,
          });

          if (result.exitCode !== 0) {
            console.error(`Skill ${skillInfo.name} failed (exit code ${result.exitCode})`);
          } else {
            skillsSucceeded.push(skillInfo.name);
          }
        }
      }

      writeState(root, {
        last_run: {
          timestamp: new Date().toISOString(),
          repos,
          skills_run: skillsSucceeded,
        },
      });

      console.log("\nDone.");
    });
}
