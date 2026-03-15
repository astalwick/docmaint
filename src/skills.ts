import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";
import picomatch from "picomatch";

export type SkillFrontmatter = {
  name: string;
  description: string;
  allowed_targets?: string[];
  output_mode?: string;
  scope?: "repo" | "cross_repo";
  file_patterns?: string[];
  memory?: string[];
  includes?: string[];
  after?: string[];
  after_only?: boolean;
  final?: boolean;
  agent?: string;
  model?: string;
  effort?: string;
};

export type Skill = {
  frontmatter: SkillFrontmatter;
  body: string;
};

export type SkillMatch = {
  skill: Skill;
  matchedFiles: string[];
  matchedPatterns: string[];
};

const SKILLS_DIR = "skills";

// Built-in skills ship with the package at the repo root.
function builtinSkillsDir(): string {
  const thisFile = fileURLToPath(import.meta.url);
  return path.join(path.dirname(thisFile), "..", SKILLS_DIR);
}

export function projectSkillsDir(root: string): string {
  return path.join(root, ".docmaint", SKILLS_DIR);
}

export function loadSkill(skillDir: string): Skill {
  const raw = fs.readFileSync(path.join(skillDir, "SKILL.md"), "utf-8");
  const normalized = raw.replace(/\r\n/g, "\n").trimStart();
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) throw new Error(`Invalid SKILL.md in ${skillDir}: no frontmatter found`);

  const fm = yaml.load(match[1]) as Record<string, unknown>;
  if (!fm.name || !fm.description) {
    throw new Error(`Invalid SKILL.md in ${skillDir}: frontmatter must have name and description`);
  }

  return {
    frontmatter: {
      ...(fm as unknown as SkillFrontmatter),
      scope: (fm.scope as SkillFrontmatter["scope"]) ?? "repo",
    },
    body: match[2].trim(),
  };
}

export function listSkills(
  skillsDir: string,
): { name: string; description: string; after?: string[]; after_only?: boolean; final?: boolean }[] {
  if (!fs.existsSync(skillsDir)) return [];

  return fs
    .readdirSync(skillsDir)
    .filter((name) => fs.existsSync(path.join(skillsDir, name, "SKILL.md")))
    .map((name) => {
      const skill = loadSkill(path.join(skillsDir, name));
      return {
        name: skill.frontmatter.name,
        description: skill.frontmatter.description,
        after: skill.frontmatter.after,
        after_only: skill.frontmatter.after_only,
        final: skill.frontmatter.final,
      };
    });
}

export function loadAllSkills(skillsDir: string): Skill[] {
  if (!fs.existsSync(skillsDir)) return [];
  return fs.readdirSync(skillsDir)
    .filter((name) => fs.existsSync(path.join(skillsDir, name, "SKILL.md")))
    .map((name) => loadSkill(path.join(skillsDir, name)));
}

export function explainSkillMatches(skills: Skill[], changedFiles: string[]): SkillMatch[] {
  const matches: SkillMatch[] = [];

  for (const skill of skills) {
    const patterns = skill.frontmatter.file_patterns;
    if (!patterns) continue;

    const matchedPatterns = patterns.filter((pattern) => {
      const isMatch = picomatch(pattern);
      return changedFiles.some((file) => isMatch(file));
    });

    if (matchedPatterns.length === 0) continue;

    const matchedFiles = changedFiles.filter((file) => {
      return matchedPatterns.some((pattern) => picomatch(pattern)(file));
    });

    matches.push({
      skill,
      matchedFiles,
      matchedPatterns,
    });
  }

  return matches;
}

export function matchSkills(skills: Skill[], changedFiles: string[]): Skill[] {
  return skills.filter((skill) => {
    if (!skill.frontmatter.file_patterns) return false;
    const isMatch = picomatch(skill.frontmatter.file_patterns);
    return changedFiles.some((file) => isMatch(file));
  });
}

export function copyBuiltinSkills(root: string, opts?: { replace?: boolean }): { added: string[]; skipped: string[]; replaced: string[] } {
  const src = builtinSkillsDir();
  const dest = projectSkillsDir(root);
  fs.mkdirSync(dest, { recursive: true });
  const added: string[] = [];
  const skipped: string[] = [];
  const replaced: string[] = [];

  for (const name of fs.readdirSync(src)) {
    const srcSkill = path.join(src, name);
    const destSkill = path.join(dest, name);

    if (fs.existsSync(destSkill)) {
      if (opts?.replace) {
        fs.rmSync(destSkill, { recursive: true });
        fs.cpSync(srcSkill, destSkill, { recursive: true });
        replaced.push(name);
      } else {
        skipped.push(name);
      }
      continue;
    }

    fs.cpSync(srcSkill, destSkill, { recursive: true });
    added.push(name);
  }

  return { added, skipped, replaced };
}
