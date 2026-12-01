import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { rankSkillMatches } from "@/server/services/catalog";

const rawSkills = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), "data/seed/skills.json"), "utf8")
) as { name: string; aliases: string[] }[];

const seedSkills = rawSkills.map((s) => ({
  id: s.name,
  name: s.name,
  aliases: s.aliases,
}));

describe("catalog skill search ranking", () => {
  it('ranks exact short skill "R" first when querying "r"', () => {
    const results = rankSkillMatches(seedSkills, "r", 10);
    expect(results[0]?.name).toBe("R");
  });

  it('ranks exact short skill "Go" first when querying "go"', () => {
    const results = rankSkillMatches(seedSkills, "go", 10);
    expect(results[0]?.name).toBe("Go");
  });

  it("ranks alias exact matches (e.g. k8s -> Kubernetes) first", () => {
    const results = rankSkillMatches(seedSkills, "k8s", 10);
    expect(results[0]?.name).toBe("Kubernetes");
  });
});
