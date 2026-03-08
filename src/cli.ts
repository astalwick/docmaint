#!/usr/bin/env node

import { Command } from "commander";
import { registerInitCommand } from "./commands/init.js";

const program = new Command();

program
  .name("docmaint")
  .description("Generate and maintain structured markdown documentation for codebases.")
  .version("0.1.0");

registerInitCommand(program);

program.parse();
