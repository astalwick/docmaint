import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

export type State = {
  last_run: {
    timestamp: string;
    repos: Record<string, { commit: string }>;
    skills_run: string[];
    skills_failed?: string[];
  };
};

const STATE_FILE = "state.yaml";

function statePath(root: string): string {
  return path.join(root, ".docmaint", STATE_FILE);
}

export function loadState(root: string): State | null {
  const file = statePath(root);
  if (!fs.existsSync(file)) return null;
  return yaml.load(fs.readFileSync(file, "utf-8")) as State;
}

export function writeState(root: string, state: State) {
  fs.writeFileSync(statePath(root), yaml.dump(state));
}
