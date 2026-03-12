import type { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../config.js";
import { getChangedFiles, getCurrentCommit, resolveCommit } from "../git.js";
import { explainSkillMatches, loadAllSkills, matchSkills, projectSkillsDir } from "../skills.js";
import { loadState } from "../state.js";

export function registerDiffCommand(program: Command) {
  program
    .command("diff")
    .description("Preview what update would do right now")
    .option("--docs-dir <path>", "Override which docs directory to use for this run")
    .option("--since <commit>", "Override the baseline commit for this run")
    .option("-s, --skill <name...>", "Only show the named skill(s)")
    .option("--repos <paths>", "Only process the named repo(s) (comma-separated)")
    .action((opts: { docsDir?: string; since?: string; skill?: string[]; repos?: string }) => {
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

      let allSkills = loadAllSkills(skillsDir);
      if (allSkills.length === 0) {
        console.log("No skills found. Run `docmaint init` or `docmaint refresh-skills`.");
        return;
      }

      if (opts.skill) {
        const unknown = opts.skill.filter((name) => !allSkills.some((skill) => skill.frontmatter.name === name));
        if (unknown.length > 0) {
          console.error(`Unknown skill(s): ${unknown.join(", ")}`);
          process.exitCode = 1;
          return;
        }
        allSkills = allSkills.filter((skill) => opts.skill!.includes(skill.frontmatter.name));
      }

      if (opts.repos) {
        const filterPaths = opts.repos.split(",").map((p) => path.resolve(root, p.trim()));
        config.repos = config.repos.filter((repo) => filterPaths.includes(path.resolve(root, repo.path)));
        if (config.repos.length === 0) {
          console.log("No repos matched the --repos filter.");
          return;
        }
      }

      const repoSkills = allSkills.filter((skill) => skill.frontmatter.scope !== "cross_repo");
      const isSingleRepo = config.repos.length === 1 && config.repos[0].path === ".";
      const crossRepoSkills = isSingleRepo
        ? []
        : allSkills.filter((skill) => skill.frontmatter.scope === "cross_repo");

      const docsDir = opts.docsDir ?? config.docs_dir;

      console.log(`Docs dir: ${docsDir}`);

      const allChangedFiles: string[] = [];

      for (const repo of config.repos) {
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
            config.repos.length === 1 && repo.path === "."
              ? docsDir
              : path.join(docsDir, repoName);
          const currentCommit = getCurrentCommit(repoPath);
          const changedFiles = getChangedFiles(repoPath, baselineCommit);
          allChangedFiles.push(...changedFiles);
          const matchedSkills = explainSkillMatches(repoSkills, changedFiles);
          const onDemandSkills = repoSkills.filter((skill) => !skill.frontmatter.file_patterns);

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
          ? explainSkillMatches(crossRepoSkills, allChangedFiles)
          : [];
        const onDemandCrossRepo = crossRepoSkills.filter((skill) => !skill.frontmatter.file_patterns);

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
          if (onDemandCrossRepo.length > 0) {
            console.log(
              `  On-demand only skills (no file_patterns): ${onDemandCrossRepo.map((skill) => skill.frontmatter.name).join(", ")}`,
            );
          }
        }
      }
    });
}
