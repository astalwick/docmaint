import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

export type MixinFrontmatter = {
  name: string;
  description: string;
  memory?: string[];
};

export type Mixin = {
  frontmatter: MixinFrontmatter;
  body: string;
};

const MIXINS_DIR = "mixins";

function builtinMixinsDir(): string {
  const thisFile = fileURLToPath(import.meta.url);
  return path.join(path.dirname(thisFile), "..", MIXINS_DIR);
}

export function projectMixinsDir(root: string): string {
  return path.join(root, ".docmaint", MIXINS_DIR);
}

export function loadMixin(mixinDir: string): Mixin {
  const raw = fs.readFileSync(path.join(mixinDir, "MIXIN.md"), "utf-8");
  const normalized = raw.replace(/\r\n/g, "\n").trimStart();
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) throw new Error(`Invalid MIXIN.md in ${mixinDir}: no frontmatter found`);

  const fm = yaml.load(match[1]) as Record<string, unknown>;
  if (!fm.name || !fm.description) {
    throw new Error(`Invalid MIXIN.md in ${mixinDir}: frontmatter must have name and description`);
  }

  return {
    frontmatter: fm as unknown as MixinFrontmatter,
    body: match[2].trim(),
  };
}

export function listMixins(mixinsDir: string): { name: string; description: string }[] {
  if (!fs.existsSync(mixinsDir)) return [];

  return fs.readdirSync(mixinsDir)
    .filter((name) => fs.existsSync(path.join(mixinsDir, name, "MIXIN.md")))
    .map((name) => {
      const mixin = loadMixin(path.join(mixinsDir, name));
      return { name: mixin.frontmatter.name, description: mixin.frontmatter.description };
    });
}

export function loadAllMixins(mixinsDir: string): Mixin[] {
  if (!fs.existsSync(mixinsDir)) return [];

  return fs.readdirSync(mixinsDir)
    .filter((name) => fs.existsSync(path.join(mixinsDir, name, "MIXIN.md")))
    .map((name) => loadMixin(path.join(mixinsDir, name)));
}

export function copyBuiltinMixins(root: string, opts?: { replace?: boolean }): { added: string[]; skipped: string[]; replaced: string[] } {
  const src = builtinMixinsDir();
  const dest = projectMixinsDir(root);
  fs.mkdirSync(dest, { recursive: true });
  const added: string[] = [];
  const skipped: string[] = [];
  const replaced: string[] = [];

  for (const name of fs.readdirSync(src)) {
    const srcMixin = path.join(src, name);
    const destMixin = path.join(dest, name);

    if (fs.existsSync(destMixin)) {
      if (opts?.replace) {
        fs.rmSync(destMixin, { recursive: true });
        fs.cpSync(srcMixin, destMixin, { recursive: true });
        replaced.push(name);
      } else {
        skipped.push(name);
      }
      continue;
    }

    fs.cpSync(srcMixin, destMixin, { recursive: true });
    added.push(name);
  }

  return { added, skipped, replaced };
}
