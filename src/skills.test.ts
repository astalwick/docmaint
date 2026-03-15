import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  copyBuiltinSkills,
  explainSkillMatches,
  listSkills,
  loadAllSkills,
  loadSkill,
  matchSkills,
  projectSkillsDir,
} from "./skills.js";

function makeTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "docmaint-test-"));
}

function writeSkill(dir: string, name: string, frontmatter: string, body: string) {
  const skillDir = path.join(dir, name);
  fs.mkdirSync(skillDir, { recursive: true });
  fs.writeFileSync(path.join(skillDir, "SKILL.md"), `---\n${frontmatter}\n---\n${body}`);
}

test("loadSkill parses frontmatter and body from a SKILL.md", () => {
  const tmp = makeTmpDir();
  writeSkill(
    tmp,
    "test-skill",
    'name: test-skill\ndescription: A test skill.\nallowed_targets:\n  - "docs/**"\noutput_mode: create\nmemory:\n  - coverage\nincludes:\n  - coverage-discovery',
    "# Purpose\n\nDo the thing.",
  );

  const skill = loadSkill(path.join(tmp, "test-skill"));
  expect(skill.frontmatter.name).toBe("test-skill");
  expect(skill.frontmatter.allowed_targets).toEqual(["docs/**"]);
  expect(skill.frontmatter.memory).toEqual(["coverage"]);
  expect(skill.frontmatter.includes).toEqual(["coverage-discovery"]);
  expect(skill.body).toContain("# Purpose");

  fs.rmSync(tmp, { recursive: true });
});

test('loadSkill defaults scope to "repo" when omitted', () => {
  const tmp = makeTmpDir();
  writeSkill(tmp, "test-skill", "name: test-skill\ndescription: A test skill.\nallowed_targets: []\noutput_mode: create", "body");

  const skill = loadSkill(path.join(tmp, "test-skill"));
  expect(skill.frontmatter.scope).toBe("repo");

  fs.rmSync(tmp, { recursive: true });
});

test('loadSkill parses scope when set to "cross_repo"', () => {
  const tmp = makeTmpDir();
  writeSkill(
    tmp,
    "test-skill",
    "name: test-skill\ndescription: A test skill.\nallowed_targets: []\noutput_mode: create\nscope: cross_repo",
    "body",
  );

  const skill = loadSkill(path.join(tmp, "test-skill"));
  expect(skill.frontmatter.scope).toBe("cross_repo");

  fs.rmSync(tmp, { recursive: true });
});

test("listSkills finds all skills in a directory", () => {
  const tmp = makeTmpDir();
  writeSkill(tmp, "skill-a", "name: skill-a\ndescription: First.\nallowed_targets: []\noutput_mode: create", "body a");
  writeSkill(tmp, "skill-b", "name: skill-b\ndescription: Second.\nallowed_targets: []\noutput_mode: create", "body b");

  const skills = listSkills(tmp);
  const names = skills.map((s) => s.name);
  expect(names).toContain("skill-a");
  expect(names).toContain("skill-b");

  fs.rmSync(tmp, { recursive: true });
});

test("listSkills returns empty array for missing directory", () => {
  expect(listSkills("/nonexistent/path")).toEqual([]);
});

test("loadSkill handles CRLF line endings and empty body", () => {
  const tmp = makeTmpDir();
  const skillDir = path.join(tmp, "crlf-skill");
  fs.mkdirSync(skillDir, { recursive: true });
  fs.writeFileSync(path.join(skillDir, "SKILL.md"), "---\r\nname: crlf\r\ndescription: Test.\r\n---\r\n");

  const skill = loadSkill(skillDir);
  expect(skill.frontmatter.name).toBe("crlf");
  expect(skill.body).toBe("");

  fs.rmSync(tmp, { recursive: true });
});

test("loadSkill works with only name and description", () => {
  const tmp = makeTmpDir();
  writeSkill(tmp, "minimal", "name: minimal\ndescription: A minimal skill.", "Do the thing.");

  const skill = loadSkill(path.join(tmp, "minimal"));
  expect(skill.frontmatter.name).toBe("minimal");
  expect(skill.frontmatter.description).toBe("A minimal skill.");
  expect(skill.frontmatter.allowed_targets).toBeUndefined();
  expect(skill.frontmatter.output_mode).toBeUndefined();
  expect(skill.frontmatter.scope).toBe("repo");
  expect(skill.body).toBe("Do the thing.");

  fs.rmSync(tmp, { recursive: true });
});

test("loadSkill parses after, after_only, and final fields", () => {
  const tmp = makeTmpDir();
  writeSkill(
    tmp,
    "with-after",
    "name: with-after\ndescription: Has after.\nafter:\n  - review\n  - cross-link",
    "body",
  );
  writeSkill(
    tmp,
    "after-only",
    "name: after-only\ndescription: After only.\nafter_only: true",
    "body",
  );
  writeSkill(
    tmp,
    "final-skill",
    "name: final-skill\ndescription: Final skill.\nfinal: true",
    "body",
  );

  const withAfter = loadSkill(path.join(tmp, "with-after"));
  expect(withAfter.frontmatter.after).toEqual(["review", "cross-link"]);
  expect(withAfter.frontmatter.after_only).toBeUndefined();

  const afterOnly = loadSkill(path.join(tmp, "after-only"));
  expect(afterOnly.frontmatter.after_only).toBe(true);

  const finalSkill = loadSkill(path.join(tmp, "final-skill"));
  expect(finalSkill.frontmatter.final).toBe(true);

  fs.rmSync(tmp, { recursive: true });
});

test("loadSkill throws on missing frontmatter fields", () => {
  const tmp = makeTmpDir();
  writeSkill(tmp, "bad-skill", "name: bad-skill", "body");

  expect(() => loadSkill(path.join(tmp, "bad-skill"))).toThrow("must have name and description");

  fs.rmSync(tmp, { recursive: true });
});

test("loadAllSkills loads all skills and can be filtered by name", () => {
  const tmp = makeTmpDir();
  writeSkill(tmp, "alpha", "name: alpha\ndescription: A.\nallowed_targets: []\noutput_mode: create", "body");
  writeSkill(tmp, "beta", "name: beta\ndescription: B.\nallowed_targets: []\noutput_mode: create", "body");
  writeSkill(tmp, "gamma", "name: gamma\ndescription: C.\nallowed_targets: []\noutput_mode: create", "body");

  const all = loadAllSkills(tmp);
  expect(all).toHaveLength(3);

  const filtered = all.filter((s) => ["alpha", "gamma"].includes(s.frontmatter.name));
  expect(filtered.map((s) => s.frontmatter.name).sort()).toEqual(["alpha", "gamma"]);

  fs.rmSync(tmp, { recursive: true });
});

test("loadAllSkills returns empty array for missing directory", () => {
  expect(loadAllSkills("/nonexistent/path")).toEqual([]);
});

describe("matchSkills", () => {
  function makeSkill(name: string, file_patterns?: string[]) {
    return {
      frontmatter: { name, description: "", allowed_targets: [], output_mode: "create", file_patterns },
      body: "",
    };
  }

  test("skills without file_patterns are excluded (on-demand only)", () => {
    const skills = [makeSkill("manual-skill")];
    const result = matchSkills(skills, ["README.md"]);
    expect(result).toHaveLength(0);
  });

  test("skills with matching file_patterns are included", () => {
    const skills = [
      makeSkill("arch", ["src/**"]),
      makeSkill("patterns", ["lib/**"]),
    ];
    const result = matchSkills(skills, ["src/cli.ts"]);
    expect(result.map((s) => s.frontmatter.name)).toEqual(["arch"]);
  });

  test("skills with non-matching file_patterns are excluded", () => {
    const skills = [makeSkill("arch", ["src/**", "*.proto"])];
    const result = matchSkills(skills, ["README.md", "docs/overview.md"]);
    expect(result).toHaveLength(0);
  });

  test("wildcard pattern matches any file", () => {
    const skills = [makeSkill("summary", ["*"])];
    const result = matchSkills(skills, ["anything.txt"]);
    expect(result).toHaveLength(1);
  });

  test("explainSkillMatches reports matching files and patterns", () => {
    const skills = [makeSkill("arch", ["src/**", "*.proto"])];
    const result = explainSkillMatches(skills, ["src/cli.ts", "schema.proto", "README.md"]);

    expect(result).toEqual([
      {
        skill: skills[0],
        matchedFiles: ["src/cli.ts", "schema.proto"],
        matchedPatterns: ["src/**", "*.proto"],
      },
    ]);
  });
});

test("copyBuiltinSkills copies skills and does not overwrite existing ones", () => {
  const tmp = makeTmpDir();

  // First copy — should create at least one built-in skill
  const first = copyBuiltinSkills(tmp);
  const copiedSkills = fs.readdirSync(projectSkillsDir(tmp));
  expect(copiedSkills.length).toBeGreaterThan(0);
  expect(first.added.length).toBeGreaterThan(0);

  const skillPath = path.join(projectSkillsDir(tmp), copiedSkills[0], "SKILL.md");
  expect(fs.existsSync(skillPath)).toBe(true);

  // Modify the copied skill
  fs.writeFileSync(skillPath, "customized");

  // Second copy — should NOT overwrite
  const second = copyBuiltinSkills(tmp);
  expect(fs.readFileSync(skillPath, "utf-8")).toBe("customized");
  expect(second.skipped.length).toBe(copiedSkills.length);

  fs.rmSync(tmp, { recursive: true });
});
