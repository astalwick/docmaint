import type { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../config.js";
import { loadState } from "../state.js";
import { countCommitsAhead, getChangedFiles, getCurrentCommit, resolveCommit } from "../git.js";
import { loadAllSkills, matchSkills, projectSkillsDir } from "../skills.js";

export function registerStatusCommand(program: Command) {
  program
    .command("status")
    .description("Show the current state of documentation")
    .option("-r, --repo <path...>", "Only show the named repo(s)")
    .option("-s, --skill <name...>", "Only show the named skill(s)")
    .action((opts: { repo?: string[]; skill?: string[] }) => {
      const root = process.cwd();
      const config = loadConfig(root);
      const state = loadState(root);
      const skillsDir = projectSkillsDir(root);

      if (!config) {
        console.log("No config found. Run `docmaint init` first.");
        return;
      }

      if (!state) {
        console.log("No previous run found. Run `docmaint run` first.");
        return;
      }

      if (!fs.existsSync(skillsDir)) {
        console.log("No skills directory found. Run `docmaint init` first.");
        return;
      }

      let allSkills = loadAllSkills(skillsDir);

      if (opts.skill) {
        const unknown = opts.skill.filter((name) => !allSkills.some((s) => s.frontmatter.name === name));
        if (unknown.length > 0) {
          console.error(`Unknown skill(s): ${unknown.join(", ")}`);
          process.exitCode = 1;
          return;
        }
        allSkills = allSkills.filter((s) => opts.skill!.includes(s.frontmatter.name));
      }

      const filterPaths = opts.repo?.map((p) => path.resolve(root, p));
      const repos_to_process = filterPaths
        ? config.repos.filter((repo) => filterPaths.includes(path.resolve(root, repo.path)))
        : config.repos;

      if (filterPaths && repos_to_process.length === 0) {
        console.log("No repos matched the --repo filter.");
        return;
      }

      const repoSkills = allSkills.filter((skill) => skill.frontmatter.scope !== "cross_repo");
      const primaryRepoSkills = repoSkills.filter((skill) => !skill.frontmatter.final);
      const finalRepoSkills = repoSkills.filter((skill) => skill.frontmatter.final);
      const isSingleRepo = repos_to_process.length === 1 && repos_to_process[0].path === ".";
      const crossRepoSkills = isSingleRepo
        ? []
        : allSkills.filter((skill) => skill.frontmatter.scope === "cross_repo");
      const primaryCrossRepoSkills = crossRepoSkills.filter((skill) => !skill.frontmatter.final);
      const finalCrossRepoSkills = crossRepoSkills.filter((skill) => skill.frontmatter.final);

      console.log(`Last run: ${state.last_run.timestamp}`);
      console.log(`Skills run: ${state.last_run.skills_run.join(", ")}`);

      const allChangedFiles: string[] = [];
      let repoSkillsReady = false;

      for (const repo of repos_to_process) {
        const baselineInput = state.last_run.repos[repo.path]?.commit;

        if (!baselineInput) {
          console.log(`\nRepo ${repo.path}: no previous commit recorded.`);
          continue;
        }

        try {
          const repoPath = path.resolve(root, repo.path);
          const baselineCommit = resolveCommit(repoPath, baselineInput);
          const currentCommit = getCurrentCommit(repoPath);
          const changedFiles = getChangedFiles(repoPath, baselineCommit);
          allChangedFiles.push(...changedFiles);
          const matchedSkills = matchSkills(primaryRepoSkills, changedFiles);
          const ahead = countCommitsAhead(repoPath, baselineCommit, currentCommit);

          console.log(`\nRepo ${repo.path}:`);
          console.log(`  Baseline: ${baselineCommit} (state)`);
          console.log(`  Current HEAD: ${currentCommit}`);
          console.log(`  Commits ahead: ${ahead}`);
          console.log(`  Changed files: ${changedFiles.length}`);

          if (changedFiles.length === 0) {
            console.log("  No changed files since baseline.");
            continue;
          }

          if (matchedSkills.length === 0) {
            console.log("  No skills would run right now.");
            continue;
          }

          repoSkillsReady = true;
          console.log(`  Skills ready: ${matchedSkills.map((skill) => skill.frontmatter.name).join(", ")}`);
          if (finalRepoSkills.length > 0) {
            console.log(`  Final skills ready: ${finalRepoSkills.map((skill) => skill.frontmatter.name).join(", ")}`);
          }
        } catch {
          console.log(`\nRepo ${repo.path}: baseline commit ${baselineInput} is not available.`);
          process.exitCode = 1;
          return;
        }
      }

      if (crossRepoSkills.length > 0) {
        const matchedCrossRepo = matchSkills(primaryCrossRepoSkills, allChangedFiles);

        console.log(`\nCross-repo:`);

        if (allChangedFiles.length === 0) {
          console.log("  No changed files across repos.");
        } else if (matchedCrossRepo.length === 0) {
          if (finalCrossRepoSkills.length > 0 && repoSkillsReady) {
            console.log(`  Final skills ready: ${finalCrossRepoSkills.map((skill) => skill.frontmatter.name).join(", ")}`);
          } else {
            console.log("  No cross-repo skills would run right now.");
          }
        } else {
          console.log(`  Skills ready: ${matchedCrossRepo.map((skill) => skill.frontmatter.name).join(", ")}`);
          if (finalCrossRepoSkills.length > 0) {
            console.log(`  Final skills ready: ${finalCrossRepoSkills.map((skill) => skill.frontmatter.name).join(", ")}`);
          }
        }
      }
    });
}
