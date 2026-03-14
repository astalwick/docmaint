#!/usr/bin/env node

import { Command } from "commander";
import { registerAddRepoCommand } from "./commands/add-repo.js";
import { registerInitCommand } from "./commands/init.js";
import { registerLsCommand } from "./commands/ls.js";
import { registerPlanCommand } from "./commands/plan.js";
import { registerRefreshSkillsCommand } from "./commands/refresh-skills.js";
import { registerRemoveRepoCommand } from "./commands/remove-repo.js";
import { registerRunCommand } from "./commands/run.js";
import { registerStatusCommand } from "./commands/status.js";

const program = new Command();

program
  .name("docmaint")
  .description("Generate and maintain structured markdown documentation for codebases.")
  .version("0.1.0");

registerAddRepoCommand(program);
registerInitCommand(program);
registerLsCommand(program);
registerPlanCommand(program);
registerRefreshSkillsCommand(program);
registerRemoveRepoCommand(program);
registerRunCommand(program);
registerStatusCommand(program);

program.parse();
