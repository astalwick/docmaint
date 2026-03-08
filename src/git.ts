import { execSync } from "node:child_process";

export function getCurrentCommit(repoPath: string): string {
  return execSync("git rev-parse HEAD", { cwd: repoPath, encoding: "utf-8" }).trim();
}

export function getChangedFiles(repoPath: string, sinceCommit: string): string[] {
  const output = execSync(`git diff ${sinceCommit}..HEAD --name-only`, {
    cwd: repoPath,
    encoding: "utf-8",
  }).trim();
  if (!output) return [];
  return output.split("\n");
}
