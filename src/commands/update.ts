import type { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../config.js";
import { loadSkill, matchSkills, projectSkillsDir } from "../skills.js";
import { buildUpdatePrompt, invokeAgent } from "../agent.js";
import { loadState, writeState } from "../state.js";
import { getCurrentCommit, getChangedFiles } from "../git.js";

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

      if (!fs.existsSync(skillsDir)) {
        console.log("No skills directory found. Run `docmaint init` first.");
        return;
      }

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

        // Load all skills, then filter to those relevant to the changed files.
        // Skills without file_patterns are on-demand only (use --skill to run them).
        const allSkills = fs.readdirSync(skillsDir)
          .filter((name) => fs.existsSync(path.join(skillsDir, name, "SKILL.md")))
          .map((name) => loadSkill(path.join(skillsDir, name)));
        const relevantSkills = matchSkills(allSkills, changedFiles);

        if (relevantSkills.length === 0) {
          console.log("No skills matched the changed files.");
          continue;
        }

        for (const skill of relevantSkills) {
          console.log(`Running skill: ${skill.frontmatter.name}`);
          const prompt = buildUpdatePrompt(skill.body, config.docs_dir, changedFiles);
          const result = await invokeAgent({
            prompt,
            workingDir: repoPath,
            agent: config.agent,
          });

          if (result.exitCode !== 0) {
            console.error(`Skill ${skill.frontmatter.name} failed (exit code ${result.exitCode})`);
          } else {
            skillsSucceeded.push(skill.frontmatter.name);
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
