import type { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../config.js";
import { loadAllSkills, matchSkills, projectSkillsDir } from "../skills.js";
import {
  agentExists,
  buildCrossRepoUpdatePrompt,
  buildFinalCrossRepoPrompt,
  buildFinalRepoPrompt,
  buildUpdatePrompt,
  detectAgentBackend,
} from "../agent.js";
import { diffSnapshots, runPass, runAfterPasses, snapshotDocsDir } from "../pass.js";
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

      // Prerequisite: git repo
      try {
        getCurrentCommit(root);
      } catch {
        console.error("Not a git repository.");
        process.exitCode = 1;
        return;
      }

      // Prerequisite: agent binary
      const configAgent = config.agent;
      const defaultAgent = opts.agent ?? configAgent;
      if (!agentExists(defaultAgent)) {
        console.error(`Agent CLI '${defaultAgent}' not found on PATH.`);
        process.exitCode = 1;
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
      const primaryRepoSkills = repoSkills.filter((skill) => !skill.frontmatter.final);
      const finalRepoSkills = repoSkills.filter((skill) => skill.frontmatter.final);
      const isSingleRepo = repos_to_process.length === 1 && repos_to_process[0].path === ".";
      const crossRepoSkills = isSingleRepo
        ? []
        : selectedSkills.filter((skill) => skill.frontmatter.scope === "cross_repo");
      const primaryCrossRepoSkills = crossRepoSkills.filter((skill) => !skill.frontmatter.final);
      const finalCrossRepoSkills = crossRepoSkills.filter((skill) => skill.frontmatter.final);

      // Failed skills from last run to retry
      const failedFromLastRun = (!isFullPass && !explicitSkills)
        ? (state?.last_run.skills_failed ?? [])
        : [];
      if (failedFromLastRun.length > 0) {
        console.log(`Retrying previously failed: ${failedFromLastRun.join(", ")}`);
      }

      const docsDir = opts.docsDir ?? config.docs_dir;
      const backend = detectAgentBackend(defaultAgent);

      console.log(`Agent: ${defaultAgent}${backend ? ` (${backend})` : ""}`);
      console.log(`Docs dir: ${docsDir}`);

      // Preserve state for repos we're not processing
      const repos: Record<string, { commit: string }> = { ...state?.last_run.repos };
      const changedFilesByRepo: Record<string, string[]> = {};
      const reposInScope: Array<{ name: string; path: string }> = [];
      const skillsSucceeded: string[] = [];
      const skillsFailed: string[] = [];
      const allTouchedFiles = new Set<string>();
      const repoFinalRuns: Array<{
        repoPathKey: string;
        repoName: string;
        repoPath: string;
        repoDocsDir: string;
        workingDir: string;
        beforeDocs: Map<string, string>;
      }> = [];
      const crossRepoBeforeDocs = finalCrossRepoSkills.length > 0
        ? snapshotDocsDir(path.resolve(root, docsDir))
        : new Map<string, string>();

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
        const resolvedDocsDir = path.resolve(root, repoDocsDir);
        const currentCommit = getCurrentCommit(repoPath);
        repos[repo.path] = { commit: currentCommit };
        const beforeDocs = finalRepoSkills.length > 0
          ? snapshotDocsDir(resolvedDocsDir)
          : new Map<string, string>();

        // Determine changed files and which skills to run
        let changedFiles: string[] = [];
        let skills: typeof primaryRepoSkills;

        if (isFullPass || explicitSkills) {
          skills = primaryRepoSkills;
          const label = explicitSkills ? "selected via --skill" : "full pass";
          console.log(`\nRepo ${repo.path}:`);
          console.log(`  Docs dir: ${repoDocsDir}`);
          if (skills.length > 0) {
            console.log(`  Skills to run: ${skills.map((s) => s.frontmatter.name).join(", ")} (${label})`);
          }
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

            if (changedFiles.length === 0 && failedFromLastRun.length === 0) {
              console.log("  No changed files since baseline.");
              continue;
            }

            const matched = matchSkills(primaryRepoSkills, changedFiles);

            // Union matched skills with failed skills from last run
            const failedRepoSkills = failedFromLastRun.length > 0
              ? primaryRepoSkills.filter(
                  (s) => failedFromLastRun.includes(s.frontmatter.name) && !matched.some((m) => m.frontmatter.name === s.frontmatter.name),
                )
              : [];
            skills = [...matched, ...failedRepoSkills];

            changedFilesByRepo[repoName] = changedFiles;
            reposInScope.push({ name: repoName, path: repoPath });

            if (changedFiles.length > 0) {
              console.log(`  Changed files: ${changedFiles.length}`);
            }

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

        if (finalRepoSkills.length > 0 && (isFullPass || explicitSkills || skills.length > 0)) {
          repoFinalRuns.push({
            repoPathKey: repo.path,
            repoName,
            repoPath,
            repoDocsDir,
            workingDir,
            beforeDocs,
          });
        }

        const totalRepoSkills = skills.length;
        let repoSkillIndex = 0;
        for (const skill of skills) {
          repoSkillIndex++;
          const agent = opts.agent ?? skill.frontmatter.agent ?? configAgent;
          const model = opts.model ?? skill.frontmatter.model;
          const effort = opts.effort ?? skill.frontmatter.effort;
          console.log(`Running skill: ${skill.frontmatter.name} (${repoSkillIndex}/${totalRepoSkills})`);
          const prompt = buildUpdatePrompt(root, skill, repoName, repoPath, repoDocsDir, changedFiles);
          const result = await runPass({ prompt, workingDir, agent, model, effort, docsDir: resolvedDocsDir });
          for (const f of result.touchedFiles) allTouchedFiles.add(f);

          if (result.exitCode !== 0) {
            console.error(`Skill ${skill.frontmatter.name} failed (exit code ${result.exitCode})`);
            hadSkillFailures = true;
            skillsFailed.push(skill.frontmatter.name);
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
              skillsFailed.push(skill.frontmatter.name);
            }
          }
        }
      }

      // Cross-repo skills
      const allChangedFiles = Object.values(changedFilesByRepo).flat();
      const shouldRunCrossRepo = isFullPass || explicitSkills || allChangedFiles.length > 0;

      if (primaryCrossRepoSkills.length > 0 && shouldRunCrossRepo) {
        const matched = (isFullPass || explicitSkills)
          ? primaryCrossRepoSkills
          : matchSkills(primaryCrossRepoSkills, allChangedFiles);

        // Union with failed cross-repo skills from last run
        const failedCrossRepoSkills = (!isFullPass && !explicitSkills && failedFromLastRun.length > 0)
          ? primaryCrossRepoSkills.filter(
              (s) => failedFromLastRun.includes(s.frontmatter.name) && !matched.some((m) => m.frontmatter.name === s.frontmatter.name),
            )
          : [];
        const crossSkills = [...matched, ...failedCrossRepoSkills];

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

          const totalCrossSkills = crossSkills.length;
          let crossSkillIndex = 0;
          for (const skill of crossSkills) {
            crossSkillIndex++;
            const agent = opts.agent ?? skill.frontmatter.agent ?? configAgent;
            const model = opts.model ?? skill.frontmatter.model;
            const effort = opts.effort ?? skill.frontmatter.effort;
            console.log(`Running skill: ${skill.frontmatter.name} (${crossSkillIndex}/${totalCrossSkills})`);
            const prompt = buildCrossRepoUpdatePrompt(root, skill, crossRepoRepos, docsDir, changedFilesByRepo);
            const resolvedDocsDir = path.resolve(root, docsDir);
            const result = await runPass({ prompt, workingDir: root, agent, model, effort, docsDir: resolvedDocsDir });
            for (const f of result.touchedFiles) allTouchedFiles.add(f);

            if (result.exitCode !== 0) {
              console.error(`Skill ${skill.frontmatter.name} failed (exit code ${result.exitCode})`);
              hadSkillFailures = true;
              skillsFailed.push(skill.frontmatter.name);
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
                skillsFailed.push(skill.frontmatter.name);
              }
            }
          }
        }
      }

      for (const repoRun of repoFinalRuns) {
        const afterDocs = snapshotDocsDir(path.resolve(root, repoRun.repoDocsDir));
        const touchedFiles = diffSnapshots(repoRun.beforeDocs, afterDocs);

        if (!explicitSkills && touchedFiles.length === 0) {
          continue;
        }

        console.log(`\nRepo ${repoRun.repoPathKey}:`);
        console.log(`  Final skills: ${finalRepoSkills.map((skill) => skill.frontmatter.name).join(", ")}`);

        const totalFinalSkills = finalRepoSkills.length;
        let finalSkillIndex = 0;
        for (const skill of finalRepoSkills) {
          finalSkillIndex++;
          const agent = opts.agent ?? skill.frontmatter.agent ?? configAgent;
          const model = opts.model ?? skill.frontmatter.model;
          const effort = opts.effort ?? skill.frontmatter.effort;
          console.log(`Running final skill: ${skill.frontmatter.name} (${finalSkillIndex}/${totalFinalSkills})`);
          const prompt = buildFinalRepoPrompt(
            root,
            skill,
            repoRun.repoName,
            repoRun.repoPath,
            repoRun.repoDocsDir,
            touchedFiles,
          );
          const result = await runPass({
            prompt,
            workingDir: repoRun.workingDir,
            agent,
            model,
            effort,
            docsDir: path.resolve(root, repoRun.repoDocsDir),
          });
          for (const f of result.touchedFiles) allTouchedFiles.add(f);

          if (result.exitCode !== 0) {
            console.error(`Final skill ${skill.frontmatter.name} failed (exit code ${result.exitCode})`);
            hadSkillFailures = true;
            skillsFailed.push(skill.frontmatter.name);
          } else {
            const afterOk = await runAfterPasses({
              root,
              skill,
              primaryPrompt: prompt,
              touchedFiles: result.touchedFiles,
              allSkills,
              workingDir: repoRun.workingDir,
              configAgent,
              cliAgent: opts.agent,
              cliModel: opts.model,
              cliEffort: opts.effort,
              docsDir: repoRun.repoDocsDir,
              resolvedDocsDir: path.resolve(root, repoRun.repoDocsDir),
            });
            if (afterOk) {
              skillsSucceeded.push(skill.frontmatter.name);
            } else {
              hadSkillFailures = true;
              skillsFailed.push(skill.frontmatter.name);
            }
          }
        }
      }

      if (finalCrossRepoSkills.length > 0) {
        const crossTouchedFiles = diffSnapshots(crossRepoBeforeDocs, snapshotDocsDir(path.resolve(root, docsDir)));

        if (explicitSkills || isFullPass || crossTouchedFiles.length > 0) {
          const crossRepoRepos = (isFullPass || explicitSkills)
            ? repos_to_process.map((repo) => {
                const repoPath = path.resolve(root, repo.path);
                return { name: repo.name ?? path.basename(repoPath), path: repoPath };
              })
            : reposInScope;

          console.log(`\nCross-repo docs: ${docsDir}`);
          console.log(`  Final skills: ${finalCrossRepoSkills.map((skill) => skill.frontmatter.name).join(", ")}`);

          const totalFinalCrossSkills = finalCrossRepoSkills.length;
          let finalCrossSkillIndex = 0;
          for (const skill of finalCrossRepoSkills) {
            finalCrossSkillIndex++;
            const agent = opts.agent ?? skill.frontmatter.agent ?? configAgent;
            const model = opts.model ?? skill.frontmatter.model;
            const effort = opts.effort ?? skill.frontmatter.effort;
            console.log(`Running final skill: ${skill.frontmatter.name} (${finalCrossSkillIndex}/${totalFinalCrossSkills})`);
            const prompt = buildFinalCrossRepoPrompt(
              root,
              skill,
              crossRepoRepos,
              docsDir,
              changedFilesByRepo,
              crossTouchedFiles,
            );
            const result = await runPass({
              prompt,
              workingDir: root,
              agent,
              model,
              effort,
              docsDir: path.resolve(root, docsDir),
            });
            for (const f of result.touchedFiles) allTouchedFiles.add(f);

            if (result.exitCode !== 0) {
              console.error(`Final skill ${skill.frontmatter.name} failed (exit code ${result.exitCode})`);
              hadSkillFailures = true;
              skillsFailed.push(skill.frontmatter.name);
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
                resolvedDocsDir: path.resolve(root, docsDir),
              });
              if (afterOk) {
                skillsSucceeded.push(skill.frontmatter.name);
              } else {
                hadSkillFailures = true;
                skillsFailed.push(skill.frontmatter.name);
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
          skills_failed: skillsFailed.length > 0 ? skillsFailed : undefined,
        },
      });

      if (hadSkillFailures) {
        process.exitCode = 1;
      }

      if (allTouchedFiles.size > 0) {
        const sorted = [...allTouchedFiles].sort();
        console.log(`\nDone. ${sorted.length} file${sorted.length === 1 ? "" : "s"} written under ${docsDir}:`);
        for (const file of sorted) {
          console.log(`  ${file}`);
        }
      } else {
        console.log("\nDone. No files changed.");
      }
    });
}
