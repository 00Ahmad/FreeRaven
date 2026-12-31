import { describe, expect, it } from "vitest";

import { isBlockScalarIndicator, parseSkillMd, readSkillFrontmatter } from "./skill-md.ts";

const skillMd = (frontmatter: string) => `---\n${frontmatter}\n---\n\n# Body\n`;

describe("SKILL.md multi-line frontmatter values", () => {
  it("folds a `>` description into one line", () => {
    const parsed = parseSkillMd(skillMd([
      "name: level-design",
      "description: >",
      "  Engine-neutral level design with Godot checks.",
      "  Use when laying out a level.",
      "dependencies: python>=3.10",
    ].join("\n")));
    expect(parsed).toMatchObject({
      name: "level-design",
      description: "Engine-neutral level design with Godot checks. Use when laying out a level.",
    });
  });

  it("keeps the line breaks of a `|` description", () => {
    const parsed = parseSkillMd(skillMd([
      "name: game-design-theory",
      "description: |",
      "  Comprehensive game design theory.",
      "  Master why games are fun.",
      'sasmp_version: "1.3.0"',
    ].join("\n")));
    expect(parsed).toMatchObject({ description: "Comprehensive game design theory.\nMaster why games are fun." });
  });

  it("accepts chomping indicators and keeps a blank line as a paragraph break when folding", () => {
    const { fields } = readSkillFrontmatter(skillMd([
      "description: >-",
      "  First paragraph",
      "  continues here.",
      "",
      "  Second paragraph.",
      "license: |+",
      "  MIT",
    ].join("\n")))!;
    expect(fields.description).toBe("First paragraph continues here.\nSecond paragraph.");
    expect(fields.license).toBe("MIT");
  });

  it("reads the keys after a block and ignores indented lists under other keys", () => {
    const { fields } = readSkillFrontmatter(skillMd([
      "name: tool",
      "description: >",
      "  Does a thing.",
      "parameters:",
      "  - name: framework",
      "tags: design, games",
    ].join("\n")))!;
    expect(fields).toMatchObject({ name: "tool", description: "Does a thing.", parameters: "", tags: "design, games" });
  });

  it("handles Windows line endings", () => {
    const parsed = parseSkillMd("---\r\nname: win\r\ndescription: >\r\n  Line one\r\n  line two\r\n---\r\nBody");
    expect(parsed).toMatchObject({ description: "Line one line two" });
  });

  it("still rejects an empty block description", () => {
    expect(parseSkillMd(skillMd("name: empty\ndescription: >\nlicense: MIT"))).toHaveProperty("error");
  });

  it("recognises a bare block indicator left in a stored description", () => {
    for (const value of [">", "|", ">-", "|+", ">2"]) expect(isBlockScalarIndicator(value)).toBe(true);
    for (const value of ["", "> quoted", "Use when |", "a > b"]) expect(isBlockScalarIndicator(value)).toBe(false);
  });
});
