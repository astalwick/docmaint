import type { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../config.js";
import { loadAllSkills, matchSkills, projectSkillsDir } from "../skills.js";
import { buildCrossRepoUpdatePrompt, buildUpdatePrompt, detectAgentBackend } from "../agent.js";
import { runPass, runAfterPasses } from "../pass.js";
import { loadState, writeState } from "../state.js";
import { getChangedFiles, getCurrentCommit, resolveCommit } from "../git.js";

export function registerRunCommand(program: Command) {
  program
    .command("run")
    .description("Run skills to generate or update documentation")
    .option("--all", "Run all skills, ignoring changed-file filtering")
    .option("--agent <cli>", "Override which agent CLI to use for this run")
    .option("--model <model>", "Override which model to use for this run")
    .option("--effort <level>", "Override effort level for this run")
    .option("--docs-dir <path>", "Override which docs directory to use for this run")
    .option("--since <commit>", "Override the baseline commit for this run")
    .option("-s, --skill <name...>", "Run only the named skill(s)")
    .option("-r, --repo <path...>", "Only process the named repo(s)")
    .action(async (opts: {
      all?: boolean;
      agent?: string;
      model?: string;
      effort?: string;
      docsDir?: string;
      since?: string;
      skill?: string[];
      repo?: string[];
    }) => {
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

      const allSkills = loadAllSkills(skillsDir);
      if (allSkills.length === 0) {
        console.log("No skills found. Run `docmaint init` or `docmaint refresh-skills`.");
        return;
      }

      const state = loadState(root);
      const explicitSkills = !!opts.skill;
      const isFullPass = opts.all || (!state && !opts.since && !explicitSkills);

      if (opts.skill) {
        const unknown = opts.skill.filter((name) => !allSkills.some((skill) => skill.frontmatter.name === name));
        if (unknown.length > 0) {
          console.error(`Unknown skill(s): ${unknown.join(", ")}`);
          process.exitCode = 1;
          return;
        }
      }

      const selectedSkills = opts.skill
        ? allSkills.filter((skill) => opts.skill!.includes(skill.frontmatter.name))
        : allSkills.filter((skill) => !skill.frontmatter.after_only);
      let hadSkillFailures = false;

      const filterPaths = opts.repo?.map((p) => path.resolve(root, p));
      const repos_to_process = filterPaths
        ? config.repos.filter((repo) => filterPaths.includes(path.resolve(root, repo.path)))
        : config.repos;

      if (filterPaths && repos_to_process.length === 0) {
        console.log("No repos matched the --repo filter.");
        return;
      }

      const repoSkills = selectedSkills.filter((skill) => skill.frontmatter.scope !== "cross_repo");
      const isSingleRepo = repos_to_process.length === 1 && repos_to_process[0].path === ".";
      const crossRepoSkills = isSingleRepo
        ? []
        : selectedSkills.filter((skill) => skill.frontmatter.scope === "cross_repo");

      const configAgent = config.agent;
      const docsDir = opts.docsDir ?? config.docs_dir;
      const defaultAgent = opts.agent ?? configAgent;
      const backend = detectAgentBackend(defaultAgent);

      console.log(`Agent: ${defaultAgent}${backend ? ` (${backend})` : ""}`);
      console.log(`Docs dir: ${docsDir}`);

      // Preserve state for repos we're not processing
      const repos: Record<string, { commit: string }> = { ...state?.last_run.repos };
      const changedFilesByRepo: Record<string, string[]> = {};
      const reposInScope: Array<{ name: string; path: string }> = [];
      const skillsSucceeded: string[] = [];

      for (const repo of repos_to_process) {
        const repoPath = path.resolve(root, repo.path);
        const repoName = repo.name ?? path.basename(repoPath);
        const repoDocsDir =
          repos_to_process.length === 1 && repo.path === "."
            ? docsDir
            : path.join(docsDir, repoName);
        const workingDir =
          repos_to_process.length === 1 && repo.path === "."
            ? repoPath
            : root;
        const currentCommit = getCurrentCommit(repoPath);
        repos[repo.path] = { commit: currentCommit };

        // Determine changed files and which skills to run
        let changedFiles: string[] = [];
        let skills: typeof repoSkills;

        if (isFullPass || explicitSkills) {
          skills = repoSkills;
          const label = explicitSkills ? "selected via --skill" : "full pass";
          console.log(`\nRepo ${repo.path}:`);
          console.log(`  Docs dir: ${repoDocsDir}`);
          console.log(`  Skills to run: ${skills.map((s) => s.frontmatter.name).join(", ")} (${label})`);
          reposInScope.push({ name: repoName, path: repoPath });
        } else {
          const baselineInput = opts.since ?? state?.last_run.repos[repo.path]?.commit;

          if (!baselineInput) {
            console.log(`\nRepo ${repo.path}: no previous commit recorded, skipping. Run \`docmaint run --all\` or pass \`--since\`.`);
            continue;
          }

          try {
            const baselineCommit = resolveCommit(repoPath, baselineInput);
            const baselineSource = opts.since ? "--since" : "state";
            changedFiles = getChangedFiles(repoPath, baselineCommit);

            console.log(`\nRepo ${repo.path}:`);
            console.log(`  Baseline: ${baselineCommit} (${baselineSource})`);
            console.log(`  Current HEAD: ${currentCommit}`);
            console.log(`  Docs dir: ${repoDocsDir}`);

            if (changedFiles.length === 0) {
              console.log("  No changed files since baseline.");
              continue;
            }

            skills = matchSkills(repoSkills, changedFiles);
            changedFilesByRepo[repoName] = changedFiles;
            reposInScope.push({ name: repoName, path: repoPath });

            console.log(`  Changed files: ${changedFiles.length}`);

            if (skills.length === 0) {
              console.log("  No skills matched the changed files.");
              continue;
            }

            console.log(`  Skills to run: ${skills.map((skill) => skill.frontmatter.name).join(", ")}`);
          } catch {
            console.error(`Repo ${repo.path}: baseline commit ${baselineInput} is not available.`);
            process.exitCode = 1;
            return;
          }
        }

        for (const skill of skills) {
          const agent = opts.agent ?? skill.frontmatter.agent ?? configAgent;
          const model = opts.model ?? skill.frontmatter.model;
          const effort = opts.effort ?? skill.frontmatter.effort;
          console.log(`Running skill: ${skill.frontmatter.name}`);
          const prompt = buildUpdatePrompt(root, skill, repoName, repoPath, repoDocsDir, changedFiles);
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

      // Cross-repo skills
      const allChangedFiles = Object.values(changedFilesByRepo).flat();
      const shouldRunCrossRepo = isFullPass || explicitSkills || allChangedFiles.length > 0;

      if (crossRepoSkills.length > 0 && shouldRunCrossRepo) {
        const crossSkills = (isFullPass || explicitSkills)
          ? crossRepoSkills
          : matchSkills(crossRepoSkills, allChangedFiles);

        if (crossSkills.length > 0) {
          console.log(`\nCross-repo docs: ${docsDir}`);
          if (!isFullPass && !explicitSkills) {
            console.log(`  Changed files across repos: ${allChangedFiles.length}`);
          }
          console.log(`  Skills to run: ${crossSkills.map((skill) => skill.frontmatter.name).join(", ")}`);

          const crossRepoRepos = (isFullPass || explicitSkills)
            ? repos_to_process.map((repo) => {
                const repoPath = path.resolve(root, repo.path);
                return { name: repo.name ?? path.basename(repoPath), path: repoPath };
              })
            : reposInScope;

          for (const skill of crossSkills) {
            const agent = opts.agent ?? skill.frontmatter.agent ?? configAgent;
            const model = opts.model ?? skill.frontmatter.model;
            const effort = opts.effort ?? skill.frontmatter.effort;
            console.log(`Running skill: ${skill.frontmatter.name}`);
            const prompt = buildCrossRepoUpdatePrompt(root, skill, crossRepoRepos, docsDir, changedFilesByRepo);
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
