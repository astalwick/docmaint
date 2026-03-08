import { spawn } from "node:child_process";

export type InvokeOpts = {
  prompt: string;
  workingDir: string;
  agent: string;
};

export function buildPrompt(skillBody: string, docsDir: string): string {
  return [
    `You are documenting a code repository. Write documentation files under ${docsDir}.`,
    "",
    skillBody,
    "",
    `Create an index.md in ${docsDir} that links to all other docs you create.`,
    `All files must be written under ${docsDir}.`,
  ].join("\n");
}

export function invokeAgent(opts: InvokeOpts): Promise<{ exitCode: number }> {
  return new Promise((resolve) => {
    const child = spawn(opts.agent, [
      "-p", opts.prompt,
      "--allowedTools", "Read,Edit,Write,Glob,Grep,Bash",
    ], {
      cwd: opts.workingDir,
      stdio: "inherit",
    });

    child.on("close", (code) => {
      resolve({ exitCode: code ?? 1 });
    });
  });
}
