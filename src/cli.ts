#!/usr/bin/env node

import { Command } from "commander";
import { registerInitCommand } from "./commands/init.js";
import { registerLsCommand } from "./commands/ls.js";
import { registerStatusCommand } from "./commands/status.js";
import { registerUpdateCommand } from "./commands/update.js";

const program = new Command();

program
  .name("docmaint")
  .description("Generate and maintain structured markdown documentation for codebases.")
  .version("0.1.0");

registerInitCommand(program);
registerLsCommand(program);
registerStatusCommand(program);
registerUpdateCommand(program);

program.parse();
