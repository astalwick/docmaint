import fs from "node:fs";
import path from "node:path";

const MEMORY_DIR = "memory";

export function memoryDir(root: string): string {
  return path.join(root, ".docmaint", MEMORY_DIR);
}

export function loadMemoryFile(root: string, name: string): string {
  const filePath = path.join(memoryDir(root), `${name}.yaml`);
  if (!fs.existsSync(filePath)) return "";
  return fs.readFileSync(filePath, "utf-8");
}

export function listMemoryFiles(root: string): string[] {
  const dir = memoryDir(root);
  if (!fs.existsSync(dir)) return [];

  return fs.readdirSync(dir)
    .filter((name) => name.endsWith(".yaml"))
    .map((name) => name.slice(0, -".yaml".length));
}
