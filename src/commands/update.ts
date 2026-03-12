import type { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../config.js";
import { loadAllSkills, matchSkills, projectSkillsDir } from "../skills.js";
import { buildCrossRepoUpdatePrompt, buildUpdatePrompt, detectAgentBackend } from "../agent.js";
import { runPass, runAfterPasses } from "../pass.js";
import { loadState, writeState } from "../state.js";
import { getChangedFiles, getCurrentCommit, resolveCommit } from "../git.js";

export function registerUpdateCommand(program: Command) {
  program
    .command("update")
    .description("Incrementally update docs based on what changed since the last run")
    .option("--agent <cli>", "Override which agent CLI to use for this run")
    .option("--model <model>", "Override which model to use for this run")
    .option("--effort <level>", "Override effort level for this run (low, medium, high, max)")
    .option("--docs-dir <path>", "Override which docs directory to use for this run")
    .option("--since <commit>", "Override the baseline commit for this run")
    .option("-s, --skill <name...>", "Run only the named skill(s)")
    .option("--repos <paths>", "Only process the named repo(s) (comma-separated)")
    .action(async (opts: { agent?: string; model?: string; effort?: string; docsDir?: string; since?: string; skill?: string[]; repos?: string }) => {
      const root = process.cwd();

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

      const state = loadState(root);
      if (!state && !opts.since) {
        console.log("No previous run found. Run `docmaint init` first or pass `--since <commit>`.");
        return;
      }

      const allSkills = loadAllSkills(skillsDir);
      if (allSkills.length === 0) {
        console.log("No skills found. Run `docmaint init` or `docmaint refresh-skills`.");
        return;
      }
      let selectedSkills = allSkills;
      let hadSkillFailures = false;

      if (opts.skill) {
        const unknown = opts.skill.filter((name) => !allSkills.some((skill) => skill.frontmatter.name === name));
        if (unknown.length > 0) {
          console.error(`Unknown skill(s): ${unknown.join(", ")}`);
          process.exitCode = 1;
          return;
        }
        selectedSkills = allSkills.filter((skill) => opts.skill!.includes(skill.frontmatter.name));
      } else {
        selectedSkills = allSkills.filter((skill) => !skill.frontmatter.after_only);
      }
      const repoSkills = selectedSkills.filter((skill) => skill.frontmatter.scope !== "cross_repo");
      const isSingleRepo = config.repos.length === 1 && config.repos[0].path === ".";
      const crossRepoSkills = isSingleRepo
        ? []
        : selectedSkills.filter((skill) => skill.frontmatter.scope === "cross_repo");

      if (opts.repos) {
        const filterPaths = opts.repos.split(",").map((p) => path.resolve(root, p.trim()));
        config.repos = config.repos.filter((repo) => filterPaths.includes(path.resolve(root, repo.path)));
        if (config.repos.length === 0) {
          console.log("No repos matched the --repos filter.");
          return;
        }
      }

      const configAgent = config.agent;
      const docsDir = opts.docsDir ?? config.docs_dir;
      const defaultAgent = opts.agent ?? configAgent;
      const backend = detectAgentBackend(defaultAgent);

      console.log(`Agent: ${defaultAgent}${backend ? ` (${backend})` : ""}`);
      console.log(`Docs dir: ${docsDir}`);

      const repos: Record<string, { commit: string }> = {};
      const changedFilesByRepo: Record<string, string[]> = {};
      const reposInScope: Array<{ name: string; path: string }> = [];
      const skillsSucceeded: string[] = [];

      for (const repo of config.repos) {
        const baselineSource = opts.since ? "--since" : "state";
        const baselineInput = opts.since ?? state?.last_run.repos[repo.path]?.commit;

        if (!baselineInput) {
          console.log(`\nRepo ${repo.path}: no previous commit recorded, skipping. Run \`docmaint init\` first.`);
          continue;
        }

        try {
          const repoPath = path.resolve(root, repo.path);
          const baselineCommit = resolveCommit(repoPath, baselineInput);
          const repoName = repo.name ?? path.basename(repoPath);
          const repoDocsDir =
            config.repos.length === 1 && repo.path === "."
              ? docsDir
              : path.join(docsDir, repoName);
          const workingDir =
            config.repos.length === 1 && repo.path === "."
              ? repoPath
              : root;
          const currentCommit = getCurrentCommit(repoPath);
          const changedFiles = getChangedFiles(repoPath, baselineCommit);
          const skills = opts.skill ? repoSkills : matchSkills(repoSkills, changedFiles);

          repos[repo.path] = { commit: currentCommit };

          console.log(`\nRepo ${repo.path}:`);
          console.log(`  Baseline: ${baselineCommit} (${baselineSource})`);
          console.log(`  Current HEAD: ${currentCommit}`);
          console.log(`  Docs dir: ${repoDocsDir}`);

          if (changedFiles.length === 0) {
            console.log("  No changed files since baseline.");
            continue;
          }

          reposInScope.push({ name: repoName, path: repoPath });
          changedFilesByRepo[repoName] = changedFiles;

          console.log(`  Changed files: ${changedFiles.length}`);

          if (opts.skill) {
            console.log(`  Skills to run: ${skills.map((skill) => skill.frontmatter.name).join(", ")} (selected via --skill)`);
          } else if (skills.length === 0) {
            console.log("  No skills matched the changed files.");
            continue;
          } else {
            console.log(`  Skills to run: ${skills.map((skill) => skill.frontmatter.name).join(", ")}`);
          }

          for (const skill of skills) {
            const agent = opts.agent ?? skill.frontmatter.agent ?? configAgent;
            const model = opts.model ?? skill.frontmatter.model;
            const effort = opts.effort ?? skill.frontmatter.effort;
            console.log(`Running skill: ${skill.frontmatter.name}`);
            const prompt = buildUpdatePrompt(
              root,
              skill,
              repoName,
              repoPath,
              repoDocsDir,
              changedFiles,
            );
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
        } catch {
          console.error(`Repo ${repo.path}: baseline commit ${baselineInput} is not available.`);
          process.exitCode = 1;
          return;
        }
      }

      const changedFiles = Object.values(changedFilesByRepo).flat();
      const matchedCrossRepoSkills = opts.skill ? crossRepoSkills : matchSkills(crossRepoSkills, changedFiles);

      if (changedFiles.length > 0 && matchedCrossRepoSkills.length > 0) {
        console.log(`\nCross-repo docs: ${docsDir}`);
        console.log(`  Changed files across repos: ${changedFiles.length}`);
        console.log(`  Skills to run: ${matchedCrossRepoSkills.map((skill) => skill.frontmatter.name).join(", ")}`);

        for (const skill of matchedCrossRepoSkills) {
          const agent = opts.agent ?? skill.frontmatter.agent ?? configAgent;
          const model = opts.model ?? skill.frontmatter.model;
          const effort = opts.effort ?? skill.frontmatter.effort;
          console.log(`Running skill: ${skill.frontmatter.name}`);
          const prompt = buildCrossRepoUpdatePrompt(root, skill, reposInScope, docsDir, changedFilesByRepo);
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

      console.log("\nDone.");
    });
}
