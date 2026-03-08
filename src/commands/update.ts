import type { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../config.js";
import { loadAllSkills, matchSkills, projectSkillsDir } from "../skills.js";
import { buildUpdatePrompt, detectAgentBackend, invokeAgent } from "../agent.js";
import { loadState, writeState } from "../state.js";
import { getCurrentCommit, getChangedFiles } from "../git.js";

export function registerUpdateCommand(program: Command) {
  program
    .command("update")
    .description("Incrementally update docs based on what changed since the last run")
    .option("--agent <cli>", "Override which agent CLI to use for this run")
    .option("-s, --skill <name...>", "Run only the named skill(s)")
    .action(async (opts: { agent?: string; skill?: string[] }) => {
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

      const allSkills = loadAllSkills(skillsDir);

      if (opts.skill) {
        const unknown = opts.skill.filter((s) => !allSkills.some((sk) => sk.frontmatter.name === s));
        if (unknown.length > 0) {
          console.error(`Unknown skill(s): ${unknown.join(", ")}`);
          process.exitCode = 1;
          return;
        }
      }

      const agent = opts.agent ?? config.agent;
      const backend = detectAgentBackend(agent);

      console.log(`Agent: ${agent}${backend ? ` (${backend})` : ""}`);

      const repos: Record<string, { commit: string }> = {};
      const skillsSucceeded: string[] = [];

      for (const repo of config.repos) {
        const repoPath = path.resolve(root, repo.path);
        const repoName = repo.name ?? path.basename(repoPath);
        const docsDir =
          config.repos.length === 1 && repo.path === "."
            ? config.docs_dir
            : path.join(config.docs_dir, repoName);
        const workingDir =
          config.repos.length === 1 && repo.path === "."
            ? repoPath
            : root;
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

        // When --skill is given, run exactly those skills (skip file_patterns matching).
        // Otherwise, filter by file_patterns (skills without file_patterns are on-demand only).
        let skills;
        if (opts.skill) {
          skills = allSkills.filter((sk) => opts.skill!.includes(sk.frontmatter.name));
        } else {
          skills = matchSkills(allSkills, changedFiles);
        }

        if (skills.length === 0) {
          console.log("No skills matched the changed files.");
          continue;
        }

        for (const skill of skills) {
          console.log(`Running skill: ${skill.frontmatter.name}`);
          const prompt = buildUpdatePrompt(skill.body, repoName, repoPath, docsDir, changedFiles);
          const result = await invokeAgent({
            prompt,
            workingDir,
            agent,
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
