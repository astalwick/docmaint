import type { Command } from "commander";
import { loadConfig } from "../config.js";
import { listSkills, loadSkill, projectSkillsDir } from "../skills.js";
import { buildUpdatePrompt, invokeAgent } from "../agent.js";
import { loadState, writeState } from "../state.js";
import { getCurrentCommit, getChangedFiles } from "../git.js";
import path from "node:path";

export function registerUpdateCommand(program: Command) {
  program
    .command("update")
    .description("Incrementally update docs based on what changed since the last run")
    .action(async () => {
      const root = process.cwd();

      const state = loadState(root);
      if (!state) {
        console.log("No previous run found. Run `docmaint init` first.");
        return;
      }

      const config = loadConfig(root);
      if (!config) {
        console.log("No config found. Run `docmaint init` first.");
        return;
      }

      const skillsDir = projectSkillsDir(root);
      const skills = listSkills(skillsDir);

      const repos: Record<string, { commit: string }> = {};
      const skillsSucceeded: string[] = [];

      for (const repo of config.repos) {
        const repoPath = path.resolve(root, repo.path);
        const lastCommit = state.last_run.repos[repo.path]?.commit;

        if (!lastCommit) {
          console.log(`\nRepo ${repo.path}: no previous commit recorded, skipping. Run \`docmaint init\` first.`);
          continue;
        }

        const changedFiles = getChangedFiles(repoPath, lastCommit);
        repos[repo.path] = { commit: getCurrentCommit(repoPath) };

        if (changedFiles.length === 0) {
          console.log(`\nRepo ${repo.path}: no changes since last run.`);
          continue;
        }

        console.log(`\nRepo ${repo.path}: ${changedFiles.length} file(s) changed.`);

        for (const skillInfo of skills) {
          console.log(`Running skill: ${skillInfo.name}`);
          const skill = loadSkill(path.join(skillsDir, skillInfo.name));
          const prompt = buildUpdatePrompt(skill.body, config.docs_dir, changedFiles);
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
