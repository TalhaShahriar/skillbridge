import type { MarketRegion } from "@prisma/client";
import {
  EXPERIENCE_LABELS,
  FICTIONAL_SOURCES,
  getSourceMeta,
  WORK_MODE_LABELS,
} from "@/lib/format";
import { db } from "@/server/db";

export type DashboardMarket = "ALL" | "BD" | "GLOBAL";

export interface DashboardSourceItem {
  source: string;
  label: string;
  count: number;
  fictional: boolean;
}

export interface TopSkillItem {
  skillId: string;
  name: string;
  category: string;
  count: number;
  pct: number;
}

export interface RoleCountItem {
  roleId: string;
  name: string;
  slug: string;
  count: number;
}

export interface SplitItem {
  name: string;
  value: number;
}

export interface CategoryTopSkills {
  category: string;
  skills: TopSkillItem[];
}

export interface MarketCompareData {
  bdCount: number;
  globalCount: number;
  bdTopSkills: TopSkillItem[];
  globalTopSkills: TopSkillItem[];
  bdWorkMode: SplitItem[];
  globalWorkMode: SplitItem[];
}

export interface DashboardData {
  totals: {
    jobs: number;
    bdJobs: number;
    globalJobs: number;
    skillsTracked: number;
    roles: number;
    datasetJobs: number;
    manualBdJobs: number;
    sampleJobs: number;
    datasetName: string;
    datasetUrl: string | null;
  };
  selectedMarket: DashboardMarket;
  selectedRoleId: string | null;
  selectedRoleName: string | null;
  scopeJobCount: number;
  topSkills: TopSkillItem[];
  jobsByRole: RoleCountItem[];
  workModeSplit: SplitItem[];
  levelSplit: SplitItem[];
  topSkillsByCategory: CategoryTopSkills[];
  roles: { id: string; name: string; slug: string }[];
  sources: DashboardSourceItem[];
  compare: MarketCompareData;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatEnumLabel(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

export async function getDashboardData(
  roleId?: string,
  market: DashboardMarket = "ALL"
): Promise<DashboardData> {
  const datasetName = process.env.DATASET_NAME?.trim() || "Job Dataset";
  const datasetUrl = process.env.DATASET_URL?.trim() || null;

  if (!process.env.DATABASE_URL) {
    return {
      totals: {
        jobs: 0,
        bdJobs: 0,
        globalJobs: 0,
        skillsTracked: 0,
        roles: 0,
        datasetJobs: 0,
        manualBdJobs: 0,
        sampleJobs: 0,
        datasetName,
        datasetUrl,
      },
      selectedMarket: market,
      selectedRoleId: null,
      selectedRoleName: null,
      scopeJobCount: 0,
      topSkills: [],
      jobsByRole: [],
      workModeSplit: [],
      levelSplit: [],
      topSkillsByCategory: [],
      roles: [],
      sources: [],
      compare: {
        bdCount: 0,
        globalCount: 0,
        bdTopSkills: [],
        globalTopSkills: [],
        bdWorkMode: [],
        globalWorkMode: [],
      },
    };
  }

  const nonFictionalWhere =
    FICTIONAL_SOURCES.length > 0
      ? { source: { notIn: FICTIONAL_SOURCES } }
      : {};
  const marketFilter: { market?: MarketRegion; source?: { notIn: string[] } } = {
    ...nonFictionalWhere,
    ...(market === "BD" || market === "GLOBAL" ? { market } : {}),
  };
  const scopeWhere = {
    ...marketFilter,
    ...(roleId ? { roleId } : {}),
  };

  const [
    totalJobs,
    bdJobs,
    globalJobs,
    skillsTracked,
    rolesList,
    sourceGroups,
    roleGroups,
    workModeGroups,
    levelGroups,
    allSkills,
    jobSkillGroups,
    scopeJobCount,
    bdScopeCount,
    globalScopeCount,
    bdSkillGroups,
    globalSkillGroups,
    bdWorkModeGroups,
    globalWorkModeGroups,
  ] = await Promise.all([
    db.job.count({ where: nonFictionalWhere }),
    db.job.count({ where: { ...nonFictionalWhere, market: "BD" } }),
    db.job.count({ where: { ...nonFictionalWhere, market: "GLOBAL" } }),
    db.skill.count(),
    db.jobRole.findMany({
      select: { id: true, name: true, slug: true },
      orderBy: { name: "asc" },
    }),
    db.job.groupBy({
      by: ["source"],
      _count: { id: true },
    }),
    db.job.groupBy({
      by: ["roleId"],
      where: marketFilter,
      _count: { id: true },
    }),
    db.job.groupBy({
      by: ["workMode"],
      where: marketFilter,
      _count: { id: true },
    }),
    db.job.groupBy({
      by: ["level"],
      where: marketFilter,
      _count: { id: true },
    }),
    db.skill.findMany({
      select: { id: true, name: true, category: true },
    }),
    db.jobSkill.groupBy({
      by: ["skillId"],
      where: { job: scopeWhere },
      _count: { skillId: true },
      orderBy: { _count: { skillId: "desc" } },
    }),
    db.job.count({
      where: scopeWhere,
    }),
    db.job.count({
      where: { ...nonFictionalWhere, market: "BD", ...(roleId ? { roleId } : {}) },
    }),
    db.job.count({
      where: {
        ...nonFictionalWhere,
        market: "GLOBAL",
        ...(roleId ? { roleId } : {}),
      },
    }),
    db.jobSkill.groupBy({
      by: ["skillId"],
      where: {
        job: { ...nonFictionalWhere, market: "BD", ...(roleId ? { roleId } : {}) },
      },
      _count: { skillId: true },
      orderBy: { _count: { skillId: "desc" } },
      take: 12,
    }),
    db.jobSkill.groupBy({
      by: ["skillId"],
      where: {
        job: {
          ...nonFictionalWhere,
          market: "GLOBAL",
          ...(roleId ? { roleId } : {}),
        },
      },
      _count: { skillId: true },
      orderBy: { _count: { skillId: "desc" } },
      take: 12,
    }),
    db.job.groupBy({
      by: ["workMode"],
      where: { ...nonFictionalWhere, market: "BD", ...(roleId ? { roleId } : {}) },
      _count: { id: true },
    }),
    db.job.groupBy({
      by: ["workMode"],
      where: {
        ...nonFictionalWhere,
        market: "GLOBAL",
        ...(roleId ? { roleId } : {}),
      },
      _count: { id: true },
    }),
  ]);

  let manualBdJobs = 0;
  let sampleJobs = 0;
  let datasetJobs = 0;
  const sources: DashboardSourceItem[] = [];
  for (const g of sourceGroups) {
    const meta = getSourceMeta(g.source);
    sources.push({
      source: g.source,
      label: meta.label,
      count: g._count.id,
      fictional: meta.fictional,
    });
    if (g.source === "manual-bd") {
      manualBdJobs += g._count.id;
    } else if (meta.fictional) {
      sampleJobs += g._count.id;
    } else {
      datasetJobs += g._count.id;
    }
  }
  sources.sort((a, b) => b.count - a.count);

  const roleById = new Map(rolesList.map((r) => [r.id, r]));
  const selectedRole = roleId ? roleById.get(roleId) ?? null : null;

  const jobsByRole: RoleCountItem[] = roleGroups
    .map((g) => {
      const role = g.roleId ? roleById.get(g.roleId) : null;
      return {
        roleId: g.roleId ?? "other",
        name: role?.name ?? "Other",
        slug: role?.slug ?? "other",
        count: g._count.id,
      };
    })
    .sort((a, b) => b.count - a.count);

  const workModeSplit: SplitItem[] = workModeGroups
    .map((g) => ({
      name: WORK_MODE_LABELS[g.workMode] ?? formatEnumLabel(g.workMode),
      value: g._count.id,
    }))
    .sort((a, b) => b.value - a.value);

  const levelSplit: SplitItem[] = levelGroups
    .map((g) => ({
      name: EXPERIENCE_LABELS[g.level] ?? formatEnumLabel(g.level),
      value: g._count.id,
    }))
    .sort((a, b) => b.value - a.value);

  const skillById = new Map(allSkills.map((s) => [s.id, s]));

  const buildRankedSkills = (
    groups: { skillId: string; _count: { skillId: number } }[],
    denominator: number
  ): TopSkillItem[] => {
    const items: TopSkillItem[] = [];
    for (const g of groups) {
      const skill = skillById.get(g.skillId);
      if (!skill) continue;
      const count = g._count.skillId;
      items.push({
        skillId: g.skillId,
        name: skill.name,
        category: skill.category,
        count,
        pct: denominator > 0 ? roundOneDecimal((count / denominator) * 100) : 0,
      });
    }
    return items;
  };

  const rankedSkills = buildRankedSkills(jobSkillGroups, scopeJobCount);
  const topSkills = rankedSkills.slice(0, 15);

  const bdTopSkills = buildRankedSkills(bdSkillGroups, bdScopeCount).slice(0, 10);
  const globalTopSkills = buildRankedSkills(globalSkillGroups, globalScopeCount).slice(0, 10);
  const bdWorkMode: SplitItem[] = bdWorkModeGroups
    .map((g) => ({
      name: WORK_MODE_LABELS[g.workMode] ?? formatEnumLabel(g.workMode),
      value: g._count.id,
    }))
    .sort((a, b) => b.value - a.value);
  const globalWorkMode: SplitItem[] = globalWorkModeGroups
    .map((g) => ({
      name: WORK_MODE_LABELS[g.workMode] ?? formatEnumLabel(g.workMode),
      value: g._count.id,
    }))
    .sort((a, b) => b.value - a.value);

  const categoryMap = new Map<string, TopSkillItem[]>();
  for (const item of rankedSkills) {
    const list = categoryMap.get(item.category) ?? [];
    if (list.length < 5) {
      list.push(item);
      categoryMap.set(item.category, list);
    }
  }

  const topSkillsByCategory: CategoryTopSkills[] = Array.from(
    categoryMap.entries()
  )
    .map(([category, skills]) => ({ category, skills }))
    .sort((a, b) => a.category.localeCompare(b.category));

  return {
    totals: {
      jobs: totalJobs,
      bdJobs,
      globalJobs,
      skillsTracked,
      roles: rolesList.length,
      datasetJobs,
      manualBdJobs,
      sampleJobs,
      datasetName,
      datasetUrl,
    },
    selectedMarket: market,
    selectedRoleId: selectedRole?.id ?? null,
    selectedRoleName: selectedRole?.name ?? null,
    scopeJobCount,
    topSkills,
    jobsByRole,
    workModeSplit,
    levelSplit,
    topSkillsByCategory,
    roles: rolesList,
    sources,
    compare: {
      bdCount: bdScopeCount,
      globalCount: globalScopeCount,
      bdTopSkills,
      globalTopSkills,
      bdWorkMode,
      globalWorkMode,
    },
  };
}
