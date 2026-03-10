import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { loadMemoryFile } from "./memory.js";
import { loadMixin, projectMixinsDir } from "./mixins.js";
import type { Skill } from "./skills.js";

const require = createRequire(import.meta.url);
const JsonlParser = require("stream-json/jsonl/Parser.js");

type AgentBackendName = "claude" | "codex";

export type InvokeOpts = {
  prompt: string;
  workingDir: string;
  agent: string;
};

export function buildSkillInstructions(root: string, skill: Skill): string {
  const mixinNames = Array.from(new Set(skill.frontmatter.includes ?? []));
  const mixins = mixinNames.map((name) => loadMixin(path.join(projectMixinsDir(root), name)));
  const memoryNames = Array.from(
    new Set([
      ...(skill.frontmatter.memory ?? []),
      ...mixins.flatMap((mixin) => mixin.frontmatter.memory ?? []),
    ]),
  );

  const sections: string[] = [];

  for (const memoryName of memoryNames) {
    const contents = loadMemoryFile(root, memoryName).trim();
    if (!contents) {
      sections.push([
        `## Memory: ${memoryName}`,
        `The current contents of .docmaint/memory/${memoryName}.yaml are empty.`,
      ].join("\n"));
      continue;
    }

    sections.push([
      `## Memory: ${memoryName}`,
      `The following is the current contents of .docmaint/memory/${memoryName}.yaml:`,
      "```yaml",
      contents,
      "```",
    ].join("\n"));
  }

  sections.push(skill.body);

  for (const mixin of mixins) {
    sections.push([
      `## Additional behavior: ${mixin.frontmatter.name}`,
      mixin.body,
    ].join("\n\n"));
  }

  return sections.join("\n\n");
}

const TEMPLATE_VARS = [
  "{previous_skill_name}",
  "{previous_skill_description}",
  "{previous_skill_prompt}",
  "{touched_files}",
  "{docs_dir}",
];

export function cleanTemplateVars(text: string): string {
  let result = text;
  for (const v of TEMPLATE_VARS) {
    result = result.replaceAll(v, "n/a");
  }
  return result;
}

export function buildPrompt(
  root: string,
  skill: Skill,
  repoName: string,
  repoPath: string,
  docsDir: string,
): string {
  return [
    `You are documenting the repository "${repoName}" at ${repoPath}. Write documentation files under ${docsDir}.`,
    "",
    cleanTemplateVars(buildSkillInstructions(root, skill)),
    "",
    `Create an index.md in ${docsDir} that links to all other docs you create.`,
    `All files must be written under ${docsDir}.`,
  ].join("\n");
}

export function buildUpdatePrompt(
  root: string,
  skill: Skill,
  repoName: string,
  repoPath: string,
  docsDir: string,
  changedFiles: string[],
): string {
  return [
    `You are updating documentation for the repository "${repoName}" at ${repoPath}. Documentation lives under ${docsDir}.`,
    "",
    "The following files have changed since the last documentation run:",
    ...changedFiles.map((f) => `  - ${f}`),
    "",
    "Update the existing docs to reflect these changes. Do not rewrite docs from scratch — patch what needs updating.",
    "",
    cleanTemplateVars(buildSkillInstructions(root, skill)),
    "",
    `All files must be written under ${docsDir}.`,
  ].join("\n");
}

export function buildCrossRepoPrompt(
  root: string,
  skill: Skill,
  repos: Array<{ name: string; path: string }>,
  docsDir: string,
): string {
  return [
    `You are documenting interactions across multiple repositories. Write documentation under ${docsDir}.`,
    "",
    "Repositories in scope:",
    ...repos.map((repo) => `  - ${repo.name} at ${repo.path}`),
    "",
    cleanTemplateVars(buildSkillInstructions(root, skill)),
    "",
    `All files must be written under ${docsDir}.`,
  ].join("\n");
}

export function buildCrossRepoUpdatePrompt(
  root: string,
  skill: Skill,
  repos: Array<{ name: string; path: string }>,
  docsDir: string,
  changedFilesByRepo: Record<string, string[]>,
): string {
  return [
    `You are updating cross-repository documentation. Documentation lives under ${docsDir}.`,
    "",
    "Repositories in scope:",
    ...repos.flatMap((repo) => {
      const changedFiles = changedFilesByRepo[repo.name] ?? [];
      if (changedFiles.length === 0) return [];
      return [
        `  - ${repo.name} at ${repo.path}`,
        "    Changed files:",
        ...changedFiles.map((file) => `      - ${file}`),
      ];
    }),
    "",
    "Update the existing docs to reflect these changes. Do not rewrite from scratch.",
    "",
    cleanTemplateVars(buildSkillInstructions(root, skill)),
    "",
    `All files must be written under ${docsDir}.`,
  ].join("\n");
}

export function detectAgentBackend(agent: string): AgentBackendName | null {
  const binaryName = path.basename(agent).toLowerCase();
  if (binaryName.includes("claude")) return "claude";
  if (binaryName.includes("codex")) return "codex";
  return null;
}

function summarizeClaudeToolUse(name: string, input: Record<string, unknown>): string {
  const lowerName = name.toLowerCase();
  const toolPath =
    (typeof input.file_path === "string" && input.file_path) ||
    (typeof input.path === "string" && input.path) ||
    (typeof input.target_file === "string" && input.target_file) ||
    (typeof input.target_notebook === "string" && input.target_notebook) ||
    (Array.isArray(input.paths) && typeof input.paths[0] === "string" ? input.paths[0] : null);

  if (lowerName === "read") return toolPath ? `Reading ${toolPath}` : "Reading file";
  if (lowerName === "write") return toolPath ? `Writing ${toolPath}` : "Writing file";
  if (lowerName === "edit") return toolPath ? `Editing ${toolPath}` : "Editing file";
  if (lowerName === "glob" || lowerName === "grep") return "Searching files";
  if (lowerName === "bash") return "Running shell";
  return `Running ${name}`;
}

function summarizeCodexCommand(command: string): string {
  const lowerCommand = command.toLowerCase();

  if (
    lowerCommand.includes(">") ||
    lowerCommand.includes(">>") ||
    lowerCommand.includes("tee ") ||
    lowerCommand.includes("apply_patch") ||
    lowerCommand.includes("printf ")
  ) {
    return "Writing file";
  }

  if (lowerCommand.includes("cat ") || lowerCommand.includes("sed ") || lowerCommand.includes("readfile")) {
    return "Reading file";
  }

  if (lowerCommand.includes("rg ") || lowerCommand.includes("grep ") || lowerCommand.includes("glob")) {
    return "Searching files";
  }

  return "Running shell";
}

function invokeClaudeAgent(opts: InvokeOpts): Promise<{ exitCode: number }> {
  return new Promise((resolve) => {
    const child = spawn(opts.agent, [
      "-p", opts.prompt,
      "--allowedTools", "Read,Edit,Write,Glob,Grep,Bash",
      "--verbose",
      "--output-format", "stream-json",
    ], {
      cwd: opts.workingDir,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let finalText = "";
    let sawResult = false;
    let lastProgressLine = "";

    child.stderr?.pipe(process.stderr);

    if (child.stdout) {
      const parser = new JsonlParser({ checkErrors: true });
      child.stdout.pipe(parser);

      parser.on("data", (entry: { value: unknown }) => {
        if (!entry.value || typeof entry.value !== "object") return;
        const event = entry.value as Record<string, unknown>;
        const blocks: Record<string, unknown>[] = [];

        if (event.message && typeof event.message === "object") {
          const message = event.message as Record<string, unknown>;
          if (Array.isArray(message.content)) {
            for (const item of message.content) {
              if (item && typeof item === "object") {
                blocks.push(item as Record<string, unknown>);
              }
            }
          }
        }

        if (Array.isArray(event.content)) {
          for (const item of event.content) {
            if (item && typeof item === "object") {
              blocks.push(item as Record<string, unknown>);
            }
          }
        }

        if (event.content_block && typeof event.content_block === "object") {
          blocks.push(event.content_block as Record<string, unknown>);
        }

        for (const block of blocks) {
          if (block.type !== "tool_use") continue;
          if (typeof block.name !== "string" || !block.name) continue;
          if (!block.input || typeof block.input !== "object") continue;
          const line = `  -> ${summarizeClaudeToolUse(block.name, block.input as Record<string, unknown>)}`;
          if (line && line !== lastProgressLine) {
            console.log(line);
            lastProgressLine = line;
          }
        }

        if (typeof event.result === "string" && event.result) {
          finalText = event.result;
          sawResult = true;
          return;
        }

        if (sawResult) return;

        if (event.delta && typeof event.delta === "object") {
          const delta = event.delta as Record<string, unknown>;
          if (typeof delta.text === "string" && delta.text) {
            finalText += delta.text;
          }
        }
      });

      parser.on("error", (error: Error) => {
        console.error(`Failed to parse Claude stream output: ${error.message}`);
      });
    }

    child.on("error", (error) => {
      console.error(`Failed to start agent ${opts.agent}: ${error.message}`);
      resolve({ exitCode: 1 });
    });

    child.on("close", (code) => {
      if (finalText.trim()) {
        console.log(finalText.trim());
      }
      resolve({ exitCode: code ?? 1 });
    });
  });
}

function invokeCodexAgent(opts: InvokeOpts): Promise<{ exitCode: number }> {
  return new Promise((resolve) => {
    const child = spawn(opts.agent, [
      "exec",
      "--json",
      "--sandbox", "workspace-write",
      opts.prompt,
    ], {
      cwd: opts.workingDir,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let finalText = "";
    let lastProgressLine = "";

    child.stderr?.pipe(process.stderr);

    if (child.stdout) {
      const parser = new JsonlParser({ checkErrors: true });
      child.stdout.pipe(parser);

      parser.on("data", (entry: { value: unknown }) => {
        if (!entry.value || typeof entry.value !== "object") return;
        const event = entry.value as Record<string, unknown>;

        if (event.type === "item.started" && event.item && typeof event.item === "object") {
          const item = event.item as Record<string, unknown>;
          if (item.type === "command_execution" && typeof item.command === "string" && item.command) {
            const line = `  -> ${summarizeCodexCommand(item.command)}`;
            if (line && line !== lastProgressLine) {
              console.log(line);
              lastProgressLine = line;
            }
          }
        }

        if (event.type === "item.completed" && event.item && typeof event.item === "object") {
          const item = event.item as Record<string, unknown>;
          if (item.type === "agent_message" && typeof item.text === "string" && item.text) {
            finalText = item.text;
          }
        }
      });

      parser.on("error", (error: Error) => {
        console.error(`Failed to parse Codex stream output: ${error.message}`);
      });
    }

    child.on("error", (error) => {
      console.error(`Failed to start agent ${opts.agent}: ${error.message}`);
      resolve({ exitCode: 1 });
    });

    child.on("close", (code) => {
      if (finalText.trim()) {
        console.log(finalText.trim());
      }
      resolve({ exitCode: code ?? 1 });
    });
  });
}

export function invokeAgent(opts: InvokeOpts): Promise<{ exitCode: number }> {
  const backendName = detectAgentBackend(opts.agent);

  if (backendName === "claude") return invokeClaudeAgent(opts);
  if (backendName === "codex") return invokeCodexAgent(opts);

  console.error(`Unsupported agent backend: ${opts.agent}. Supported backends: claude, codex.`);
  return Promise.resolve({ exitCode: 1 });
}
