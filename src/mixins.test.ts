import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  copyBuiltinMixins,
  listMixins,
  loadAllMixins,
  loadMixin,
  projectMixinsDir,
} from "./mixins.js";

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-"));
}

function writeMixin(dir: string, name: string, frontmatter: string, body: string) {
  const mixinDir = path.join(dir, name);
  fs.mkdirSync(mixinDir, { recursive: true });
  fs.writeFileSync(path.join(mixinDir, "MIXIN.md"), `---\n${frontmatter}\n---\n${body}`);
}

test("loadMixin parses frontmatter and body from a MIXIN.md", () => {
  const tmp = makeTmpDir();
  writeMixin(tmp, "test-mixin", "name: test-mixin\ndescription: A test mixin.\nmemory:\n  - coverage", "# Extra work\n\nTrack coverage.");

  const mixin = loadMixin(path.join(tmp, "test-mixin"));
  expect(mixin.frontmatter.name).toBe("test-mixin");
  expect(mixin.frontmatter.memory).toEqual(["coverage"]);
  expect(mixin.body).toContain("# Extra work");

  fs.rmSync(tmp, { recursive: true, force: true });
});

test("listMixins finds all mixins in a directory", () => {
  const tmp = makeTmpDir();
  writeMixin(tmp, "mixin-a", "name: mixin-a\ndescription: First.", "body a");
  writeMixin(tmp, "mixin-b", "name: mixin-b\ndescription: Second.", "body b");

  const mixins = listMixins(tmp);
  const names = mixins.map((mixin) => mixin.name);
  expect(names).toContain("mixin-a");
  expect(names).toContain("mixin-b");

  fs.rmSync(tmp, { recursive: true, force: true });
});

test("loadAllMixins returns empty array for missing directory", () => {
  expect(loadAllMixins("/nonexistent/path")).toEqual([]);
});

test("loadMixin throws on missing frontmatter fields", () => {
  const tmp = makeTmpDir();
  writeMixin(tmp, "bad-mixin", "name: bad-mixin", "body");

  expect(() => loadMixin(path.join(tmp, "bad-mixin"))).toThrow("must have name and description");

  fs.rmSync(tmp, { recursive: true, force: true });
});

test("copyBuiltinMixins copies mixins and does not overwrite existing ones", () => {
  const tmp = makeTmpDir();

  const first = copyBuiltinMixins(tmp);
  const copiedMixins = fs.readdirSync(projectMixinsDir(tmp));
  expect(copiedMixins.length).toBeGreaterThan(0);
  expect(first.added.length).toBeGreaterThan(0);

  const mixinPath = path.join(projectMixinsDir(tmp), copiedMixins[0], "MIXIN.md");
  expect(fs.existsSync(mixinPath)).toBe(true);

  fs.writeFileSync(mixinPath, "customized");

  const second = copyBuiltinMixins(tmp);
  expect(fs.readFileSync(mixinPath, "utf-8")).toBe("customized");
  expect(second.skipped.length).toBe(copiedMixins.length);

  fs.rmSync(tmp, { recursive: true, force: true });
});

test("copyBuiltinMixins replaces existing mixins when asked", () => {
  const tmp = makeTmpDir();

  const first = copyBuiltinMixins(tmp);
  expect(first.added.length).toBeGreaterThan(0);

  const mixinPath = path.join(projectMixinsDir(tmp), first.added[0], "MIXIN.md");
  fs.writeFileSync(mixinPath, "customized");

  const second = copyBuiltinMixins(tmp, { replace: true });
  expect(second.replaced.length).toBeGreaterThan(0);
  expect(fs.readFileSync(mixinPath, "utf-8")).not.toBe("customized");

  fs.rmSync(tmp, { recursive: true, force: true });
});
