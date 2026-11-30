import { describe, expect, it } from "vitest";
import { JobsQuerySchema, parseJobsQueryResilient } from "@/server/schemas";
import { formatJobSourceLabel } from "@/server/services/jobs";

describe("jobs query schema and helpers", () => {
  it("parses valid query params with defaults", () => {
    const parsed = JobsQuerySchema.parse({});
    expect(parsed).toEqual({
      page: 1,
      pageSize: 20,
    });
  });

  it("parses filters and coerces pagination numbers", () => {
    const parsed = JobsQuerySchema.parse({
      q: "  react  ",
      roleId: "role_1",
      workMode: "REMOTE",
      level: "ENTRY",
      page: "3",
      pageSize: "10",
    });
    expect(parsed).toEqual({
      q: "react",
      roleId: "role_1",
      workMode: "REMOTE",
      level: "ENTRY",
      page: 3,
      pageSize: 10,
    });
  });

  it("rejects invalid workMode, level, or out-of-range pageSize", () => {
    expect(() => JobsQuerySchema.parse({ workMode: "OTHER" })).toThrow();
    expect(() => JobsQuerySchema.parse({ level: "EXECUTIVE" })).toThrow();
    expect(() => JobsQuerySchema.parse({ pageSize: "200" })).toThrow();
    expect(() => JobsQuerySchema.parse({ page: "0" })).toThrow();
  });

  it("formats source labels consistently", () => {
    expect(formatJobSourceLabel("sample")).toBe(
      "Source: Sample postings (fictional demo data)"
    );
    expect(formatJobSourceLabel("manual-bd")).toBe(
      "Source: Curated BD postings (manual)"
    );
    expect(formatJobSourceLabel("bdjobs-2026")).toBe(
      "Source: bdjobs.com (2026)"
    );
    expect(formatJobSourceLabel("kaggle:upload")).toBe(
      "Source: Uploaded CSV (admin)"
    );
    expect(formatJobSourceLabel("kaggle:tech")).toBe(
      "Source: Uploaded CSV (kaggle:tech)"
    );
  });

  it("parseJobsQueryResilient keeps valid filters when one param is invalid", () => {
    const parsed = parseJobsQueryResilient({
      q: "react",
      market: "BD",
      workMode: "REMOTE",
      page: "abc",
      pageSize: "999",
    });
    expect(parsed).toEqual({
      q: "react",
      roleId: undefined,
      market: "BD",
      workMode: "REMOTE",
      level: undefined,
      page: 1,
      pageSize: 20,
    });
  });
});
