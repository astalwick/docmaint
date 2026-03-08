import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

export type Config = {
  agent: string;
  docs_dir: string;
  repos: { path: string; name?: string }[];
};

const DOCMAINT_DIR = ".docmaint";
const CONFIG_FILE = "config.yaml";

const DEFAULT_CONFIG: Config = {
  agent: "claude",
  docs_dir: "dmdocs/",
  repos: [{ path: "." }],
};

export function configDir(root: string): string {
  return path.join(root, DOCMAINT_DIR);
}

export function configPath(root: string): string {
  return path.join(root, DOCMAINT_DIR, CONFIG_FILE);
}

export function loadConfig(root: string): Config | null {
  const file = configPath(root);
  if (!fs.existsSync(file)) return null;
  const raw = yaml.load(fs.readFileSync(file, "utf-8")) as Record<string, unknown>;

  if (!raw.agent || !raw.docs_dir || !Array.isArray(raw.repos)) {
    throw new Error(`Invalid config at ${file}: must have agent, docs_dir, and repos fields`);
  }

  return raw as unknown as Config;
}

export function createDefaultConfig(root: string): Config {
  const dir = configDir(root);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(configPath(root), yaml.dump(DEFAULT_CONFIG));
  return DEFAULT_CONFIG;
}
