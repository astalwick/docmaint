import type { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../config.js";
import { getChangedFiles, getCurrentCommit, resolveCommit } from "../git.js";
import { explainSkillMatches, loadAllSkills, projectSkillsDir } from "../skills.js";
import { loadState } from "../state.js";

export function registerPlanCommand(program: Command) {
  program
    .command("plan")
    .description("Preview what run would do right now")
    .option("--docs-dir <path>", "Override which docs directory to use for this run")
    .option("--since <commit>", "Override the baseline commit for this run")
    .option("-s, --skill <name...>", "Show named skill(s) as unconditional")
    .option("-r, --repo <path...>", "Only process the named repo(s)")
    .action((opts: { docsDir?: string; since?: string; skill?: string[]; repo?: string[] }) => {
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

      const explicitSkills = !!opts.skill;

      if (opts.skill) {
        const unknown = opts.skill.filter((name) => !allSkills.some((skill) => skill.frontmatter.name === name));
        if (unknown.length > 0) {
          console.error(`Unknown skill(s): ${unknown.join(", ")}`);
          process.exitCode = 1;
          return;
        }
      }

      // When --skill is not given, we need state or --since for the baseline
      const state = loadState(root);
      if (!explicitSkills && !state && !opts.since) {
        console.log("No previous run found. Run `docmaint run` first or pass `--since <commit>`.");
        return;
      }

      const selectedSkills = explicitSkills
        ? allSkills.filter((skill) => opts.skill!.includes(skill.frontmatter.name))
        : allSkills;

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

      const docsDir = opts.docsDir ?? config.docs_dir;

      console.log(`Docs dir: ${docsDir}`);

      if (explicitSkills) {
        // --skill given: show these skills as unconditional (mirrors run --skill)
        for (const repo of repos_to_process) {
          const repoPath = path.resolve(root, repo.path);
          const repoName = repo.name ?? path.basename(repoPath);
          const repoDocsDir =
            repos_to_process.length === 1 && repo.path === "."
              ? docsDir
              : path.join(docsDir, repoName);

          console.log(`\nRepo ${repo.path}:`);
          console.log(`  Docs dir: ${repoDocsDir}`);
          if (primaryRepoSkills.length > 0) {
            console.log(`  Skills to run (via --skill): ${primaryRepoSkills.map((s) => s.frontmatter.name).join(", ")}`);
          }
          if (finalRepoSkills.length > 0) {
            console.log(`  Final skills to run (via --skill): ${finalRepoSkills.map((s) => s.frontmatter.name).join(", ")}`);
          }
        }

        if (crossRepoSkills.length > 0) {
          console.log(`\nCross-repo:`);
          console.log(`  Docs dir: ${docsDir}`);
          if (primaryCrossRepoSkills.length > 0) {
            console.log(`  Skills to run (via --skill): ${primaryCrossRepoSkills.map((s) => s.frontmatter.name).join(", ")}`);
          }
          if (finalCrossRepoSkills.length > 0) {
            console.log(`  Final skills to run (via --skill): ${finalCrossRepoSkills.map((s) => s.frontmatter.name).join(", ")}`);
          }
        }
        return;
      }

      // Normal incremental plan
      const allChangedFiles: string[] = [];
      let repoDocsWouldChange = false;

      for (const repo of repos_to_process) {
        const baselineSource = opts.since ? "--since" : "state";
        const baselineInput = opts.since ?? state?.last_run.repos[repo.path]?.commit;

        if (!baselineInput) {
          console.log(`\nRepo ${repo.path}: no previous commit recorded.`);
          continue;
        }

        try {
          const repoPath = path.resolve(root, repo.path);
          const baselineCommit = resolveCommit(repoPath, baselineInput);
          const repoName = repo.name ?? path.basename(repoPath);
          const repoDocsDir =
            repos_to_process.length === 1 && repo.path === "."
              ? docsDir
              : path.join(docsDir, repoName);
          const currentCommit = getCurrentCommit(repoPath);
          const changedFiles = getChangedFiles(repoPath, baselineCommit);
          allChangedFiles.push(...changedFiles);
          const matchedSkills = explainSkillMatches(primaryRepoSkills, changedFiles);
          const onDemandSkills = primaryRepoSkills.filter((skill) => !skill.frontmatter.file_patterns);

          console.log(`\nRepo ${repo.path}:`);
          console.log(`  Baseline: ${baselineCommit} (${baselineSource})`);
          console.log(`  Current HEAD: ${currentCommit}`);
          console.log(`  Docs dir: ${repoDocsDir}`);

          if (changedFiles.length === 0) {
            console.log("  No changed files since baseline.");
            console.log("  No skills matched.");
            if (onDemandSkills.length > 0) {
              console.log(
                `  On-demand only skills (no file_patterns): ${onDemandSkills.map((skill) => skill.frontmatter.name).join(", ")}`,
              );
            }
            continue;
          }

          console.log("  Changed files:");
          for (const file of changedFiles) {
            console.log(`    - ${file}`);
          }

          if (matchedSkills.length === 0) {
            console.log("  No skills matched the changed files.");
            if (onDemandSkills.length > 0) {
              console.log(
                `  On-demand only skills (no file_patterns): ${onDemandSkills.map((skill) => skill.frontmatter.name).join(", ")}`,
              );
            }
            continue;
          }

          console.log("  Matched skills:");
          for (const entry of matchedSkills) {
            console.log(`    - ${entry.skill.frontmatter.name}`);
            console.log(`      files: ${entry.matchedFiles.join(", ")}`);
            console.log(`      file_patterns: ${entry.matchedPatterns.join(", ")}`);
            console.log(`      targets: ${(entry.skill.frontmatter.allowed_targets ?? []).join(", ")}`);
          }
          repoDocsWouldChange = true;
          if (finalRepoSkills.length > 0) {
            console.log(`  Final skills: ${finalRepoSkills.map((skill) => skill.frontmatter.name).join(", ")}`);
          }
          if (onDemandSkills.length > 0) {
            console.log(
              `  On-demand only skills (no file_patterns): ${onDemandSkills.map((skill) => skill.frontmatter.name).join(", ")}`,
            );
          }
        } catch {
          console.error(`Repo ${repo.path}: baseline commit ${baselineInput} is not available.`);
          process.exitCode = 1;
          return;
        }
      }

      if (crossRepoSkills.length > 0) {
        const matchedCrossRepo = allChangedFiles.length > 0
          ? explainSkillMatches(primaryCrossRepoSkills, allChangedFiles)
          : [];
        const onDemandCrossRepo = primaryCrossRepoSkills.filter((skill) => !skill.frontmatter.file_patterns);

        console.log(`\nCross-repo:`);
        console.log(`  Docs dir: ${docsDir}`);

        if (allChangedFiles.length === 0) {
          console.log("  No changed files across repos.");
          console.log("  No skills matched.");
          if (onDemandCrossRepo.length > 0) {
            console.log(
              `  On-demand only skills (no file_patterns): ${onDemandCrossRepo.map((skill) => skill.frontmatter.name).join(", ")}`,
            );
          }
        } else if (matchedCrossRepo.length === 0 && onDemandCrossRepo.length === 0) {
          console.log("  No cross-repo skills matched the changed files.");
        } else {
          if (matchedCrossRepo.length > 0) {
            console.log("  Matched skills:");
            for (const entry of matchedCrossRepo) {
              console.log(`    - ${entry.skill.frontmatter.name}`);
              console.log(`      files: ${entry.matchedFiles.join(", ")}`);
              console.log(`      file_patterns: ${entry.matchedPatterns.join(", ")}`);
              console.log(`      targets: ${(entry.skill.frontmatter.allowed_targets ?? []).join(", ")}`);
            }
          }
          if (finalCrossRepoSkills.length > 0 && (repoDocsWouldChange || matchedCrossRepo.length > 0)) {
            console.log(`  Final skills: ${finalCrossRepoSkills.map((skill) => skill.frontmatter.name).join(", ")}`);
          }
          if (onDemandCrossRepo.length > 0) {
            console.log(
              `  On-demand only skills (no file_patterns): ${onDemandCrossRepo.map((skill) => skill.frontmatter.name).join(", ")}`,
            );
          }
        }
      }
    });
}
