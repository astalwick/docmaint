import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

export type RepoConfig = { path: string; name?: string };

export type Config = {
  agent: string;
  docs_dir: string;
  repos: RepoConfig[];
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

export function writeConfig(root: string, config: Config): Config {
  const dir = configDir(root);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(configPath(root), yaml.dump(config));
  return config;
}

export function createDefaultConfig(root: string, docsDir?: string): Config {
  const config = docsDir ? { ...DEFAULT_CONFIG, docs_dir: docsDir } : DEFAULT_CONFIG;
  return writeConfig(root, config);
}

export function createMultiRepoConfig(root: string, repoPaths: string[], docsDir?: string): Config {
  const config: Config = {
    ...DEFAULT_CONFIG,
    repos: repoPaths.map((repoPath) => {
      const trimmed = repoPath.trim();
      return {
        path: trimmed,
        name: path.basename(path.resolve(root, trimmed)),
      };
    }),
  };
  if (docsDir) config.docs_dir = docsDir;
  return writeConfig(root, config);
}

export function addRepo(root: string, repoPath: string, name?: string): Config {
  const config = loadConfig(root);
  if (!config) throw new Error("No config found. Run `docmaint init` first.");

  const resolvedNew = path.resolve(root, repoPath);
  const alreadyExists = config.repos.some((r) => path.resolve(root, r.path) === resolvedNew);
  if (alreadyExists) throw new Error(`Repo already in config: ${repoPath}`);

  config.repos.push({
    path: repoPath,
    name: name ?? path.basename(resolvedNew),
  });
  return writeConfig(root, config);
}

export function removeRepo(root: string, repoPath: string): Config {
  const config = loadConfig(root);
  if (!config) throw new Error("No config found. Run `docmaint init` first.");

  const resolvedTarget = path.resolve(root, repoPath);
  const before = config.repos.length;
  config.repos = config.repos.filter((r) => path.resolve(root, r.path) !== resolvedTarget);

  if (config.repos.length === before) {
    throw new Error(`Repo not found in config: ${repoPath}`);
  }

  return writeConfig(root, config);
}
