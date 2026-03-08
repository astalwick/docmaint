import type { Command } from "commander";
import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "../config.js";
import { getChangedFiles, getCurrentCommit, resolveCommit } from "../git.js";
import { explainSkillMatches, loadAllSkills, projectSkillsDir } from "../skills.js";
import { loadState } from "../state.js";

export function registerDiffCommand(program: Command) {
  program
    .command("diff")
    .description("Preview what update would do right now")
    .option("--docs-dir <path>", "Override which docs directory to use for this run")
    .option("--since <commit>", "Override the baseline commit for this run")
    .action((opts: { docsDir?: string; since?: string }) => {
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

      const skills = loadAllSkills(skillsDir);
      if (skills.length === 0) {
        console.log("No skills found. Run `docmaint init` or `docmaint refresh-skills`.");
        return;
      }
      const docsDir = opts.docsDir ?? config.docs_dir;

      console.log(`Docs dir: ${docsDir}`);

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
          const matchedSkills = explainSkillMatches(skills, changedFiles);
          const onDemandSkills = skills.filter((skill) => !skill.frontmatter.file_patterns);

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
            console.log(`      targets: ${entry.skill.frontmatter.allowed_targets.join(", ")}`);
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
    });
}
