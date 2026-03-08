import { execSync } from "node:child_process";

export function getCurrentCommit(repoPath: string): string {
  return execSync("git rev-parse HEAD", { cwd: repoPath, encoding: "utf-8" }).trim();
}
