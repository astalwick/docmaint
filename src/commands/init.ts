import type { Command } from "commander";
import fs from "node:fs";
import { loadConfig, createDefaultConfig, createMultiRepoConfig, configDir } from "../config.js";
import { copyBuiltinSkills } from "../skills.js";
import { copyBuiltinMixins } from "../mixins.js";
import { memoryDir } from "../memory.js";

export function registerInitCommand(program: Command) {
  program
    .command("init")
    .description("Set up documentation scaffolding (config, skills, mixins, memory)")
    .option("-r, --repo <path...>", "Repo paths to include in config (default: current directory)")
    .option("--docs-dir <path>", "Override docs directory in generated config")
    .action((opts: { repo?: string[]; docsDir?: string }) => {
      const root = process.cwd();

      const existingConfig = loadConfig(root);

      if (existingConfig) {
        console.log(`Config already exists at ${configDir(root)}. Use \`docmaint add-repo\` to modify.`);
      } else if (opts.repo) {
        createMultiRepoConfig(root, opts.repo, opts.docsDir);
        console.log(`Created ${configDir(root)}/config.yaml`);
      } else {
        createDefaultConfig(root, opts.docsDir);
        console.log(`Created ${configDir(root)}/config.yaml`);
      }

      const skillsResult = copyBuiltinSkills(root);
      if (skillsResult.added.length > 0) {
        console.log(`Skills added: ${skillsResult.added.join(", ")}`);
      }
      if (skillsResult.skipped.length > 0) {
        console.log(`Skills already present: ${skillsResult.skipped.join(", ")}`);
      }

      const mixinsResult = copyBuiltinMixins(root);
      if (mixinsResult.added.length > 0) {
        console.log(`Mixins added: ${mixinsResult.added.join(", ")}`);
      }
      if (mixinsResult.skipped.length > 0) {
        console.log(`Mixins already present: ${mixinsResult.skipped.join(", ")}`);
      }

      fs.mkdirSync(memoryDir(root), { recursive: true });

      console.log("\nReady. Run `docmaint run` to generate documentation.");
    });
}
