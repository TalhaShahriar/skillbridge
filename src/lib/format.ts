export function formatJobSourceLabel(
  source: string,
  datasetName: string
): string {
  if (source === "sample") {
    return `Source: ${datasetName} · sample`;
  }
  if (source === "manual-bd") {
    return `Source: ${datasetName} · manual-bd`;
  }
  if (source === "bdjobs-2026") {
    return "Source: bdjobs.com (2026)";
  }
  if (source === "bdjobs-2025") {
    return "Source: bdjobs.com (2025)";
  }
  if (source === "global-tech-2026") {
    return "Source: Global Tech Jobs (2026)";
  }
  return `Source: ${datasetName}`;
}

export function formatMarketLabel(market: "BD" | "GLOBAL"): string {
  return market === "BD" ? "Bangladesh" : "Global";
}
