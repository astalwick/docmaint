import type { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { loadConfig, createDefaultConfig, createMultiRepoConfig, configDir } from "../config.js";
import { copyBuiltinSkills, loadAllSkills, projectSkillsDir } from "../skills.js";
import { copyBuiltinMixins } from "../mixins.js";
import { memoryDir } from "../memory.js";
import { buildCrossRepoPrompt, buildPrompt, detectAgentBackend } from "../agent.js";
import { runPass, runAfterPasses } from "../pass.js";
import { writeState } from "../state.js";
import { getCurrentCommit } from "../git.js";

export function registerInitCommand(program: Command) {
  program
    .command("init")
    .description("Bootstrap documentation for a repository")
    .option("--repos <paths>", "Comma-separated repo paths")
    .option("--agent <cli>", "Override which agent CLI to use for this run")
    .option("--model <model>", "Override which model to use for this run")
    .option("--effort <level>", "Override effort level for this run (low, medium, high, max)")
    .option("--docs-dir <path>", "Override which docs directory to use for this run")
    .option("-s, --skill <name...>", "Run only the named skill(s)")
    .action(async (opts: { repos?: string; agent?: string; model?: string; effort?: string; docsDir?: string; skill?: string[] }) => {
      const root = process.cwd();

      let config = loadConfig(root);

      if (opts.repos) {
        const repoPaths = opts.repos
          .split(",")
          .map((repoPath) => repoPath.trim())
          .filter(Boolean);
        config = createMultiRepoConfig(root, repoPaths);
        console.log(`Created ${configDir(root)}/config.yaml`);
      } else if (config) {
        console.log(`Found existing config at ${configDir(root)}`);
      } else {
        config = createDefaultConfig(root);
        console.log(`Created ${configDir(root)}/config.yaml`);
      }

      copyBuiltinSkills(root);
      copyBuiltinMixins(root);
      fs.mkdirSync(memoryDir(root), { recursive: true });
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
      } else {
        skills = allSkills.filter((sk) => !sk.frontmatter.after_only);
      }
      const repoSkills = skills.filter((skill) => skill.frontmatter.scope !== "cross_repo");
      const isSingleRepo = config.repos.length === 1 && config.repos[0].path === ".";
      const crossRepoSkills = isSingleRepo
        ? []
        : skills.filter((skill) => skill.frontmatter.scope === "cross_repo");

      const configAgent = config.agent;
      const docsDir = opts.docsDir ?? config.docs_dir;
      const defaultAgent = opts.agent ?? configAgent;
      const backend = detectAgentBackend(defaultAgent);

      console.log(`Agent: ${defaultAgent}${backend ? ` (${backend})` : ""}`);
      console.log(`Docs dir: ${docsDir}`);
      console.log(`Skills: ${skills.map((s) => s.frontmatter.name).join(", ")}`);

      // Capture commits before the agent runs — the agent has Bash access
      // and could create commits, so we want the "before" state.
      const repos: Record<string, { commit: string }> = {};
      for (const repo of config.repos) {
        const repoPath = path.resolve(root, repo.path);
        repos[repo.path] = { commit: getCurrentCommit(repoPath) };
      }

      const skillsSucceeded: string[] = [];
      let hadSkillFailures = false;

      for (const repo of config.repos) {
        const repoPath = path.resolve(root, repo.path);
        const repoName = repo.name ?? path.basename(repoPath);
        const repoDocsDir =
          config.repos.length === 1 && repo.path === "."
            ? docsDir
            : path.join(docsDir, repoName);
        const workingDir =
          config.repos.length === 1 && repo.path === "."
            ? repoPath
            : root;
        console.log(`\nDocumenting ${repoName} at ${repoPath} -> ${repoDocsDir}`);

        for (const skill of repoSkills) {
          const agent = opts.agent ?? skill.frontmatter.agent ?? configAgent;
          const model = opts.model ?? skill.frontmatter.model;
          const effort = opts.effort ?? skill.frontmatter.effort;
          console.log(`Running skill: ${skill.frontmatter.name}`);
          const prompt = buildPrompt(root, skill, repoName, repoPath, repoDocsDir);
          const resolvedDocsDir = path.resolve(root, repoDocsDir);
          const result = await runPass({ prompt, workingDir, agent, model, effort, docsDir: resolvedDocsDir });

          if (result.exitCode !== 0) {
            console.error(`Skill ${skill.frontmatter.name} failed (exit code ${result.exitCode})`);
            hadSkillFailures = true;
          } else {
            const afterOk = await runAfterPasses({
              root,
              skill,
              primaryPrompt: prompt,
              touchedFiles: result.touchedFiles,
              allSkills,
              workingDir,
              configAgent,
              cliAgent: opts.agent,
              cliModel: opts.model,
              cliEffort: opts.effort,
              docsDir: repoDocsDir,
              resolvedDocsDir,
            });
            if (afterOk) {
              skillsSucceeded.push(skill.frontmatter.name);
            } else {
              hadSkillFailures = true;
            }
          }
        }
      }

      if (crossRepoSkills.length > 0) {
        const reposInScope = config.repos.map((repo) => {
          const repoPath = path.resolve(root, repo.path);
          return {
            name: repo.name ?? path.basename(repoPath),
            path: repoPath,
          };
        });

        console.log(`\nDocumenting cross-repo docs -> ${docsDir}`);

        for (const skill of crossRepoSkills) {
          const agent = opts.agent ?? skill.frontmatter.agent ?? configAgent;
          const model = opts.model ?? skill.frontmatter.model;
          const effort = opts.effort ?? skill.frontmatter.effort;
          console.log(`Running skill: ${skill.frontmatter.name}`);
          const prompt = buildCrossRepoPrompt(root, skill, reposInScope, docsDir);
          const resolvedDocsDir = path.resolve(root, docsDir);
          const result = await runPass({ prompt, workingDir: root, agent, model, effort, docsDir: resolvedDocsDir });

          if (result.exitCode !== 0) {
            console.error(`Skill ${skill.frontmatter.name} failed (exit code ${result.exitCode})`);
            hadSkillFailures = true;
          } else {
            const afterOk = await runAfterPasses({
              root,
              skill,
              primaryPrompt: prompt,
              touchedFiles: result.touchedFiles,
              allSkills,
              workingDir: root,
              configAgent,
              cliAgent: opts.agent,
              cliModel: opts.model,
              cliEffort: opts.effort,
              docsDir,
              resolvedDocsDir,
            });
            if (afterOk) {
              skillsSucceeded.push(skill.frontmatter.name);
            } else {
              hadSkillFailures = true;
            }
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

      if (hadSkillFailures) {
        process.exitCode = 1;
      }

      console.log("\nGit note: in a real project, you will usually commit both your docs directory and `.docmaint/`.");
      console.log("This repo ignores them for docmaint development, but user repos usually should not.");
      console.log("\nDone.");
    });
}
