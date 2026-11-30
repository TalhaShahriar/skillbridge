export interface SourceMeta {
  label: string;
  url?: string;
  market: "BD" | "GLOBAL" | "ALL";
  fictional: boolean;
}

export const SOURCE_REGISTRY: Record<string, SourceMeta> = {
  sample: {
    label: "Sample postings (fictional demo data)",
    market: "GLOBAL",
    fictional: true,
  },
  "manual-bd": {
    label: "Curated BD postings (manual)",
    market: "BD",
    fictional: false,
  },
  "bdjobs-2026": {
    label: "bdjobs.com (2026)",
    market: "BD",
    fictional: false,
  },
  "bdjobs-2025": {
    label: "bdjobs.com (2025)",
    market: "BD",
    fictional: false,
  },
  "global-tech-2026": {
    label: "Global Tech Jobs (2026)",
    market: "GLOBAL",
    fictional: false,
  },
};

export const FICTIONAL_SOURCES: string[] = Object.entries(SOURCE_REGISTRY)
  .filter(([, meta]) => meta.fictional)
  .map(([source]) => source);

export function getSourceMeta(source: string): SourceMeta {
  const known = SOURCE_REGISTRY[source];
  if (known) return known;
  return {
    label:
      source === "kaggle:upload"
        ? "Uploaded CSV (admin)"
        : `Uploaded CSV (${source})`,
    market: "ALL",
    fictional: false,
  };
}

export function formatJobSourceLabel(source: string): string {
  return `Source: ${getSourceMeta(source).label}`;
}

export function formatMarketLabel(market: "BD" | "GLOBAL"): string {
  return market === "BD" ? "Bangladesh" : "Global";
}

export const SKILL_LEVEL_LABELS: Record<string, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};

export const WORK_MODE_LABELS: Record<string, string> = {
  ONSITE: "On-site",
  REMOTE: "Remote",
  HYBRID: "Hybrid",
  UNKNOWN: "Not specified",
};

export const EXPERIENCE_LABELS: Record<string, string> = {
  INTERN: "Intern",
  ENTRY: "Entry",
  MID: "Mid-level",
  SENIOR: "Senior",
  UNKNOWN: "Not specified",
};

export function labelsToSelectItems(
  labels: Record<string, string>
): { value: string; label: string }[] {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}
