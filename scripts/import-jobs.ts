import fs from "node:fs";
import path from "node:path";
import type { MarketRegion } from "@prisma/client";
import { parse } from "csv-parse";
import { db } from "../src/server/db";
import {
  ImportColumnMappingSchema,
  importJobs,
  retagAllJobs,
} from "../src/server/services/jobImport";

function getArgValue(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1 || index + 1 >= args.length) return undefined;
  return args[index + 1];
}

function parseSalaryRangeText(raw: unknown): {
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
} {
  if (typeof raw !== "string" || !raw.trim()) {
    return { salaryMin: null, salaryMax: null, salaryCurrency: null };
  }
  const text = raw.trim();
  if (/negotiable/i.test(text)) {
    return { salaryMin: null, salaryMax: null, salaryCurrency: "BDT" };
  }
  const currency = /tk\.?|bdt|৳/i.test(text)
    ? "BDT"
    : /\$|usd/i.test(text)
      ? "USD"
      : null;
  const nums = Array.from(text.matchAll(/\d[\d,]*(?:\.\d+)?/g))
    .map((m) => Math.round(Number(m[0].replace(/,/g, ""))))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (nums.length === 0) {
    return { salaryMin: null, salaryMax: null, salaryCurrency: currency };
  }
  return {
    salaryMin: nums[0],
    salaryMax: nums.length > 1 ? nums[1] : nums[0],
    salaryCurrency: currency,
  };
}

function parseDdMmmYy(raw: unknown): string | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  const match = raw.trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/);
  if (!match) return raw.trim();
  const months: Record<string, string> = {
    jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
    jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
  };
  const month = months[match[2].toLowerCase()];
  if (!month) return undefined;
  const year = match[3].length === 2 ? `20${match[3]}` : match[3];
  const day = match[1].padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function extractIdFromUrl(url: unknown): string | undefined {
  if (typeof url !== "string") return undefined;
  const m = url.match(/(?:details\/|[?&]id=)(\d+)/);
  return m?.[1];
}

async function readCsvRows(filePath: string): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  const parser = fs.createReadStream(filePath).pipe(
    parse({
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_quotes: true,
      bom: true,
    })
  );
  for await (const row of parser) {
    rows.push(row as Record<string, unknown>);
  }
  return rows;
}

async function main() {
  const args = process.argv.slice(2);

  if (args.includes("--retag")) {
    const result = await retagAllJobs();
    console.log("Retag summary:", JSON.stringify(result, null, 2));
    return;
  }

  const limitRaw = getArgValue(args, "--limit");
  const limit = limitRaw ? Number(limitRaw) : undefined;
  if (limit !== undefined && (!Number.isFinite(limit) || limit <= 0)) {
    throw new Error(`Invalid --limit value: ${limitRaw}`);
  }

  const capRaw = getArgValue(args, "--cap");
  const perRoleCap = capRaw ? Number(capRaw) : undefined;

  const marketRaw = getArgValue(args, "--market")?.toUpperCase();
  const marketFlag: MarketRegion | undefined =
    marketRaw === "BD" || marketRaw === "GLOBAL" ? marketRaw : undefined;

  const clearSource = getArgValue(args, "--clear-source");
  if (clearSource) {
    const deleted = await db.job.deleteMany({ where: { source: clearSource } });
    console.log(`Cleared ${deleted.count} existing jobs for source="${clearSource}"`);
  }

  if (args.includes("--sample")) {
    const samplePath = path.resolve(process.cwd(), "data/seed/sample-jobs.json");
    const rows = JSON.parse(fs.readFileSync(samplePath, "utf8")) as Record<
      string,
      unknown
    >[];
    const summary = await importJobs(rows, {
      source: "sample",
      market: marketFlag ?? "GLOBAL",
      limit,
      perRoleCap,
    });
    console.log("Import summary (sample):", JSON.stringify(summary, null, 2));
    return;
  }

  if (args.includes("--bd")) {
    const bdPath = path.resolve(process.cwd(), "data/seed/bd-jobs.json");
    const rows = JSON.parse(fs.readFileSync(bdPath, "utf8")) as Record<
      string,
      unknown
    >[];
    const summary = await importJobs(rows, {
      source: "manual-bd",
      market: "BD",
      limit,
      perRoleCap,
    });
    console.log("Import summary (manual-bd):", JSON.stringify(summary, null, 2));
    return;
  }

  if (args.includes("--bd-2026")) {
    const csvPath = path.resolve(
      process.cwd(),
      "data/raw/Bangladesh-CSE-IT-Job-Market-Analysis-main/bd_cse_job_market_last3months.csv"
    );
    const rawRows = await readCsvRows(csvPath);
    const normalized = rawRows.map((r) => {
      const skills = typeof r.skills === "string" ? r.skills : "";
      const exp = typeof r.experience === "string" ? r.experience : "";
      const edu = typeof r.education === "string" ? r.education : "";
      const jobType = typeof r.job_type === "string" ? r.job_type : "";
      const workplace = typeof r.workplace === "string" ? r.workplace : "";
      const salary = typeof r.salary === "string" ? r.salary : "";
      const sal = parseSalaryRangeText(salary);
      const description = [
        skills ? `Required Skills: ${skills}` : "",
        exp ? `Experience: ${exp}` : "",
        edu ? `Education: ${edu}` : "",
        jobType ? `Job Type: ${jobType}` : "",
        workplace ? `Workplace: ${workplace}` : "",
        salary ? `Salary: ${salary}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      return {
        title: r.position,
        company: r.company_name,
        location: r.job_locations ? `${r.job_locations}, Bangladesh` : "Bangladesh",
        skills: skills.replace(/;/g, ","),
        workMode: workplace,
        level: `${exp} ${String(r.position ?? "")}`,
        salaryMin: sal.salaryMin,
        salaryMax: sal.salaryMax,
        salaryCurrency: sal.salaryCurrency ?? "BDT",
        description,
        postedAt: r.posted_date,
        sourceUrl: r.job_url,
        externalId: extractIdFromUrl(r.job_url),
      };
    });
    const summary = await importJobs(normalized, {
      source: "bdjobs-2026",
      market: "BD",
      limit,
      perRoleCap,
    });
    console.log("Import summary (bdjobs-2026):", JSON.stringify(summary, null, 2));
    return;
  }

  if (args.includes("--bd-2025")) {
    const csvPath = path.resolve(process.cwd(), "data/raw/archive/job_dataset.csv");
    const rawRows = await readCsvRows(csvPath);
    const normalized = rawRows.map((r) => {
      const exp = typeof r.Experience === "string" && r.Experience !== "Na" ? r.Experience : "";
      const edu = typeof r.Education === "string" && r.Education !== "Na" ? r.Education : "";
      const desc = typeof r["Job Description"] === "string" ? r["Job Description"] : "";
      const description = [
        desc,
        exp ? `Experience: ${exp}` : "",
        edu ? `Education: ${edu}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      return {
        title: r["Job Title"],
        company: r.Company,
        location: r.Location ? `${r.Location}, Bangladesh` : "Bangladesh",
        level: `${exp} ${String(r["Job Title"] ?? "")}`,
        salaryCurrency: "BDT",
        description,
        postedAt: parseDdMmmYy(r.Deadline),
        sourceUrl: r["Job Link"],
        externalId: extractIdFromUrl(r["Job Link"]),
      };
    });
    const summary = await importJobs(normalized, {
      source: "bdjobs-2025",
      market: "BD",
      limit,
      perRoleCap,
    });
    console.log("Import summary (bdjobs-2025):", JSON.stringify(summary, null, 2));
    return;
  }

  if (args.includes("--global-2026")) {
    const jsonPath = path.resolve(process.cwd(), "data/raw/jobs.json");
    const rawRows = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as Record<
      string,
      unknown
    >[];
    const normalized = rawRows.map((r) => {
      const sal = parseSalaryRangeText(r.salary_range);
      return {
        title: r.title,
        company: r.company,
        location: r.location,
        workMode: r.workplace_type,
        level: `${String(r.employment_type ?? "")} ${String(r.title ?? "")}`,
        salaryMin: sal.salaryMin,
        salaryMax: sal.salaryMax,
        salaryCurrency: sal.salaryCurrency ?? (sal.salaryMin ? "USD" : null),
        description: r.description,
        postedAt: "2026-06-01",
        externalId: r.id !== undefined ? `global2026-${String(r.id)}` : undefined,
      };
    });
    const summary = await importJobs(normalized, {
      source: "global-tech-2026",
      market: "GLOBAL",
      limit,
      perRoleCap,
    });
    console.log("Import summary (global-tech-2026):", JSON.stringify(summary, null, 2));
    return;
  }

  const filePath = getArgValue(args, "--file");
  const source = getArgValue(args, "--source") ?? "kaggle:jobs";

  if (!filePath) {
    throw new Error(
      "Provide --file <csv-path>, --sample, --bd, --bd-2026, --bd-2025, --global-2026, or --retag"
    );
  }

  const resolvedFile = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolvedFile)) {
    throw new Error(`CSV file not found: ${resolvedFile}`);
  }

  const configPath = path.resolve(process.cwd(), "data/seed/import-config.json");
  const config = ImportColumnMappingSchema.parse(
    JSON.parse(fs.readFileSync(configPath, "utf8"))
  );

  const parser = fs.createReadStream(resolvedFile).pipe(
    parse({
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_quotes: true,
    })
  );

  const summary = await importJobs(parser, {
    source,
    market: marketFlag,
    limit,
    perRoleCap,
    config,
  });

  console.log("Import summary:", JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});
