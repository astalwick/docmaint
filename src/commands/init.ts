import type { Command } from "commander";
import path from "node:path";
import { loadConfig, createDefaultConfig, configDir } from "../config.js";
import { copyBuiltinSkills, loadAllSkills, projectSkillsDir } from "../skills.js";
import { buildPrompt, invokeAgent } from "../agent.js";
import { writeState } from "../state.js";
import { getCurrentCommit } from "../git.js";

export function registerInitCommand(program: Command) {
  program
    .command("init")
    .description("Bootstrap documentation for a repository")
    .option("-s, --skill <name...>", "Run only the named skill(s)")
    .action(async (opts: { skill?: string[] }) => {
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
      const allSkills = loadAllSkills(skillsDir);

      let skills = allSkills;
      if (opts.skill) {
        const unknown = opts.skill.filter((s) => !allSkills.some((sk) => sk.frontmatter.name === s));
        if (unknown.length > 0) {
          console.error(`Unknown skill(s): ${unknown.join(", ")}`);
          process.exitCode = 1;
          return;
        }
        skills = allSkills.filter((sk) => opts.skill!.includes(sk.frontmatter.name));
      }

      console.log(`Skills: ${skills.map((s) => s.frontmatter.name).join(", ")}`);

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

        for (const skill of skills) {
          console.log(`Running skill: ${skill.frontmatter.name}`);
          const prompt = buildPrompt(skill.body, config.docs_dir);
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
