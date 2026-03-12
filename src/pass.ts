import fs from "node:fs";
import path from "node:path";
import { invokeAgent, renderPrompt } from "./agent.js";
import type { Skill } from "./skills.js";

export function snapshotDocsDir(dir: string): Map<string, string> {
  const result = new Map<string, string>();
  if (!fs.existsSync(dir)) return result;

  function walk(current: string) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith(".md")) {
        result.set(path.relative(dir, full), fs.readFileSync(full, "utf-8"));
      }
    }
  }

  walk(dir);
  return result;
}

export function diffSnapshots(before: Map<string, string>, after: Map<string, string>): string[] {
  const touched: string[] = [];
  for (const [file, content] of after) {
    if (!before.has(file) || before.get(file) !== content) {
      touched.push(file);
    }
  }
  return touched;
}

export type RunPassOpts = {
  prompt: string;
  workingDir: string;
  agent: string;
  model?: string;
  effort?: string;
  docsDir: string;
};

export async function runPass(opts: RunPassOpts): Promise<{ exitCode: number; touchedFiles: string[] }> {
  const before = snapshotDocsDir(opts.docsDir);
  const { exitCode } = await invokeAgent({
    prompt: opts.prompt,
    workingDir: opts.workingDir,
    agent: opts.agent,
    model: opts.model,
    effort: opts.effort,
  });
  const after = snapshotDocsDir(opts.docsDir);
  const touchedFiles = diffSnapshots(before, after);
  return { exitCode, touchedFiles };
}

export type PostPassContext = {
  previousSkillName: string;
  previousSkillDescription: string;
  previousSkillPrompt: string;
  touchedFiles: string[];
  docsDir: string;
};

export function buildPostPassPrompt(root: string, afterSkill: Skill, context: PostPassContext): string {
  return renderPrompt(root, afterSkill, {
    docs_dir: context.docsDir,
    previous_skill_name: context.previousSkillName,
    previous_skill_description: context.previousSkillDescription,
    previous_skill_prompt: context.previousSkillPrompt,
    touched_files: context.touchedFiles.map((file) => `- ${file}`).join("\n"),
  });
}

export async function runAfterPasses(opts: {
  root: string;
  skill: Skill;
  primaryPrompt: string;
  touchedFiles: string[];
  allSkills: Skill[];
  workingDir: string;
  configAgent: string;
  cliAgent?: string;
  cliModel?: string;
  cliEffort?: string;
  docsDir: string;
  resolvedDocsDir: string;
}): Promise<boolean> {
  if (!opts.skill.frontmatter.after || opts.touchedFiles.length === 0) return true;

  let allOk = true;
  for (const afterName of opts.skill.frontmatter.after) {
    const afterSkill = opts.allSkills.find((s) => s.frontmatter.name === afterName);
    if (!afterSkill) {
      console.error(`Unknown after-skill: ${afterName}`);
      continue;
    }
    console.log(`  Post-pass: ${afterName}`);
    const postPrompt = buildPostPassPrompt(opts.root, afterSkill, {
      previousSkillName: opts.skill.frontmatter.name,
      previousSkillDescription: opts.skill.frontmatter.description,
      previousSkillPrompt: opts.primaryPrompt,
      touchedFiles: opts.touchedFiles,
      docsDir: opts.docsDir,
    });
    const agent = opts.cliAgent ?? afterSkill.frontmatter.agent ?? opts.configAgent;
    const model = opts.cliModel ?? afterSkill.frontmatter.model;
    const effort = opts.cliEffort ?? afterSkill.frontmatter.effort;
    const result = await runPass({ prompt: postPrompt, workingDir: opts.workingDir, agent, model, effort, docsDir: opts.resolvedDocsDir });
    if (result.exitCode !== 0) {
      console.error(`Post-pass ${afterName} failed`);
      allOk = false;
    }
  }
  return allOk;
}
