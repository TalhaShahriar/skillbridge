import { db } from "@/server/db";

export interface CatalogSkillItem {
  id: string;
  name: string;
  category: string;
}

/**
 * Ranks candidate skills by exact name/alias match, then prefix, then substring.
 */
export function rankSkillMatches<
  T extends { id: string; name: string; aliases?: string[] },
>(candidates: T[], query: string, limit = 10): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return [...candidates]
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, limit);
  }

  const exact: T[] = [];
  const prefix: T[] = [];
  const contains: T[] = [];

  for (const item of candidates) {
    const nameLower = item.name.toLowerCase();
    const aliasesLower = (item.aliases ?? []).map((a) => a.toLowerCase());

    if (nameLower === needle || aliasesLower.includes(needle)) {
      exact.push(item);
    } else if (
      nameLower.startsWith(needle) ||
      aliasesLower.some((a) => a.startsWith(needle))
    ) {
      prefix.push(item);
    } else if (
      nameLower.includes(needle) ||
      aliasesLower.some((a) => a.includes(needle))
    ) {
      contains.push(item);
    }
  }

  const byName = (a: T, b: T) => a.name.localeCompare(b.name);
  exact.sort(byName);
  prefix.sort(byName);
  contains.sort(byName);

  const seen = new Set<string>();
  const merged: T[] = [];
  for (const group of [exact, prefix, contains]) {
    for (const item of group) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
      if (merged.length >= limit) return merged;
    }
  }

  return merged;
}

export async function searchSkills(
  q?: string,
  limit = 10
): Promise<CatalogSkillItem[]> {
  const needle = q?.trim();
  if (!needle) {
    return db.skill.findMany({
      select: { id: true, name: true, category: true },
      orderBy: { name: "asc" },
      take: limit,
    });
  }

  const needleLower = needle.toLowerCase();
  const [exact, prefix, contains] = await Promise.all([
    db.skill.findMany({
      where: {
        OR: [
          { name: { equals: needle, mode: "insensitive" } },
          { aliases: { some: { alias: needleLower } } },
        ],
      },
      select: { id: true, name: true, category: true },
      orderBy: { name: "asc" },
      take: limit,
    }),
    db.skill.findMany({
      where: {
        OR: [
          { name: { startsWith: needle, mode: "insensitive" } },
          { aliases: { some: { alias: { startsWith: needleLower } } } },
        ],
      },
      select: { id: true, name: true, category: true },
      orderBy: { name: "asc" },
      take: limit,
    }),
    db.skill.findMany({
      where: {
        OR: [
          { name: { contains: needle, mode: "insensitive" } },
          { aliases: { some: { alias: { contains: needleLower } } } },
        ],
      },
      select: { id: true, name: true, category: true },
      orderBy: { name: "asc" },
      take: limit,
    }),
  ]);

  const seen = new Set<string>();
  const merged: CatalogSkillItem[] = [];
  for (const group of [exact, prefix, contains]) {
    for (const item of group) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
      if (merged.length >= limit) return merged;
    }
  }

  return merged;
}

export async function listRoles() {
  return db.jobRole.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
    },
    orderBy: { name: "asc" },
  });
}
