import { execFileSync } from "node:child_process";

export function getCurrentCommit(repoPath: string): string {
  return execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoPath, encoding: "utf-8" }).trim();
}

export function resolveCommit(repoPath: string, commit: string): string {
  return execFileSync("git", ["rev-parse", "--verify", `${commit}^{commit}`], {
    cwd: repoPath,
    encoding: "utf-8",
  }).trim();
}

export function getChangedFiles(repoPath: string, sinceCommit: string): string[] {
  const output = execFileSync("git", ["diff", `${sinceCommit}..HEAD`, "--name-only"], {
    cwd: repoPath,
    encoding: "utf-8",
  }).trim();
  if (!output) return [];
  return output.split("\n");
}

export function countCommitsAhead(repoPath: string, sinceCommit: string, currentCommit: string): number {
  const output = execFileSync("git", ["rev-list", `${sinceCommit}..${currentCommit}`, "--count"], {
    cwd: repoPath,
    encoding: "utf-8",
  }).trim();
  return Number(output);
}
