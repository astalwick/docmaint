import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const JsonlParser = require("stream-json/jsonl/Parser.js");

type AgentBackendName = "claude" | "codex";

export type InvokeOpts = {
  prompt: string;
  workingDir: string;
  agent: string;
};

export function buildPrompt(
  skillBody: string,
  repoName: string,
  repoPath: string,
  docsDir: string,
): string {
  return [
    `You are documenting the repository "${repoName}" at ${repoPath}. Write documentation files under ${docsDir}.`,
    "",
    skillBody,
    "",
    `Create an index.md in ${docsDir} that links to all other docs you create.`,
    `All files must be written under ${docsDir}.`,
  ].join("\n");
}

export function buildUpdatePrompt(
  skillBody: string,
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
    skillBody,
    "",
    `All files must be written under ${docsDir}.`,
  ].join("\n");
}

type AgentBackend = {
  name: AgentBackendName;
  matches: (binaryName: string) => boolean;
  invoke: (opts: InvokeOpts) => Promise<{ exitCode: number }>;
};

const knownBackends: AgentBackend[] = [
  {
    name: "claude",
    matches: (binaryName) => binaryName.includes("claude"),
    invoke: invokeClaudeAgent,
  },
  {
    name: "codex",
    matches: (binaryName) => binaryName.includes("codex"),
    invoke: invokeCodexAgent,
  },
];

export function detectAgentBackend(agent: string): AgentBackendName | null {
  const binaryName = path.basename(agent).toLowerCase();
  const backend = knownBackends.find((entry) => entry.matches(binaryName));
  return backend?.name ?? null;
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function readObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function readToolInputPath(input: Record<string, unknown>): string | null {
  return (
    readString(input.file_path) ??
    readString(input.path) ??
    readString(input.target_file) ??
    readString(input.target_notebook) ??
    (Array.isArray(input.paths) ? readString(input.paths[0]) : null)
  );
}

function summarizeToolUse(name: string, input: Record<string, unknown>): string {
  const lowerName = name.toLowerCase();
  const toolPath = readToolInputPath(input);

  if (lowerName === "read") return toolPath ? `Reading ${toolPath}` : "Reading file";
  if (lowerName === "write") return toolPath ? `Writing ${toolPath}` : "Writing file";
  if (lowerName === "edit") return toolPath ? `Editing ${toolPath}` : "Editing file";
  if (lowerName === "glob" || lowerName === "grep") return "Searching files";
  if (lowerName === "bash") return "Running shell";
  return `Running ${name}`;
}

function printClaudeProgress(event: Record<string, unknown>, state: { lastLine: string }) {
  const blocks: Record<string, unknown>[] = [];
  const message = readObject(event.message);
  const contentBlock = readObject(event.content_block);

  if (message && Array.isArray(message.content)) {
    for (const item of message.content) {
      const block = readObject(item);
      if (block) blocks.push(block);
    }
  }

  if (Array.isArray(event.content)) {
    for (const item of event.content) {
      const block = readObject(item);
      if (block) blocks.push(block);
    }
  }

  if (contentBlock) {
    blocks.push(contentBlock);
  }

  for (const block of blocks) {
    if (block.type !== "tool_use") continue;
    const name = readString(block.name);
    const input = readObject(block.input);
    if (!name || !input) continue;
    const line = `  -> ${summarizeToolUse(name, input)}`;
    if (line === state.lastLine) continue;
    console.log(line);
    state.lastLine = line;
  }
}

function readClaudeFinalText(event: Record<string, unknown>): string {
  const result = readString(event.result);
  if (result) return result;

  const delta = readObject(event.delta);
  return readString(delta?.text) ?? "";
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

function printCodexProgress(event: Record<string, unknown>, state: { lastLine: string }) {
  if (event.type !== "item.started") return;

  const item = readObject(event.item);
  if (!item || item.type !== "command_execution") return;

  const command = readString(item.command);
  if (!command) return;

  const line = `  -> ${summarizeCodexCommand(command)}`;
  if (line === state.lastLine) return;
  console.log(line);
  state.lastLine = line;
}

function readCodexFinalText(event: Record<string, unknown>): string | null {
  if (event.type !== "item.completed") return null;

  const item = readObject(event.item);
  if (!item || item.type !== "agent_message") return null;

  return readString(item.text);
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
    const progress = { lastLine: "" };

    child.stderr?.pipe(process.stderr);

    if (child.stdout) {
      const parser = new JsonlParser({ checkErrors: true });
      child.stdout.pipe(parser);

      parser.on("data", (entry: { value: unknown }) => {
        const event = readObject(entry.value);
        if (!event) return;

        printClaudeProgress(event, progress);

        const result = readString(event.result);
        if (result) {
          finalText = result;
          sawResult = true;
          return;
        }

        if (sawResult) return;

        const text = readClaudeFinalText(event);
        if (text) {
          finalText += text;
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
    const progress = { lastLine: "" };

    child.stderr?.pipe(process.stderr);

    if (child.stdout) {
      const parser = new JsonlParser({ checkErrors: true });
      child.stdout.pipe(parser);

      parser.on("data", (entry: { value: unknown }) => {
        const event = readObject(entry.value);
        if (!event) return;

        printCodexProgress(event, progress);

        const text = readCodexFinalText(event);
        if (text) {
          finalText = text;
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

  if (!backendName) {
    console.error(`Unsupported agent backend: ${opts.agent}. Supported backends: claude, codex.`);
    return Promise.resolve({ exitCode: 1 });
  }

  const backend = knownBackends.find((entry) => entry.name === backendName);
  return backend ? backend.invoke(opts) : Promise.resolve({ exitCode: 1 });
}
